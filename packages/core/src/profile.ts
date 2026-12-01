import {
  clamp01,
  distributionSimilarity,
  normalizeDistribution,
  readDistribution,
  readScalar,
  readTags,
  readWeighted,
  similarity,
  type SimilarityBreakdown,
} from "./features";
import type {
  CatalogEntry,
  CategoryPlugin,
  DistributionFeature,
  OwnedItem,
  WeightedSetFeature,
} from "./types";

/** An owned item resolved against the catalog. */
export interface ResolvedItem {
  item: OwnedItem;
  entry: CatalogEntry;
}

export const ratingOf = (item: OwnedItem) => item.rating ?? 3;

/**
 * How much an item counts toward "what my collection is like". Things you love
 * count most; things you're trying to get rid of count less, since they're
 * on their way out.
 */
function presenceWeight(item: OwnedItem): number {
  const r = ratingOf(item);
  const base = 0.4 + (r - 1) * 0.15; // 0.4 .. 1.0
  return item.availability === "want-to-trade" ? base * 0.5 : base;
}

export interface CollectionProfile {
  /** featureKey -> category -> share (sums to 1). */
  distributions: Record<string, Record<string, number>>;
  /** featureKey -> tag -> mean intensity (0..1). */
  weightedSets: Record<string, Record<string, number>>;
  /** featureKey -> categories under-represented vs. an even spread. */
  gaps: Record<string, { category: string; share: number; deficit: number }[]>;
  itemCount: number;
}

export function buildProfile(
  plugin: CategoryPlugin,
  items: readonly ResolvedItem[],
): CollectionProfile {
  const distributions: CollectionProfile["distributions"] = {};
  const weightedSets: CollectionProfile["weightedSets"] = {};
  const gaps: CollectionProfile["gaps"] = {};

  let totalW = 0;
  for (const r of items) totalW += presenceWeight(r.item);

  for (const spec of plugin.features) {
    if (spec.kind === "distribution") {
      const acc: Record<string, number> = {};
      for (const r of items) {
        const d = readDistribution(r.entry, spec);
        const w = presenceWeight(r.item);
        for (const c of spec.categories) acc[c] = (acc[c] ?? 0) + (d[c] ?? 0) * w;
      }
      const dist = items.length
        ? normalizeDistribution(acc, spec.categories)
        : Object.fromEntries(spec.categories.map((c) => [c, 0]));
      distributions[spec.key] = dist;
      const even = 1 / spec.categories.length;
      gaps[spec.key] = spec.categories
        .map((c) => ({ category: c, share: dist[c] ?? 0, deficit: Math.max(0, even - (dist[c] ?? 0)) }))
        .filter((g) => items.length > 0 && g.share < even * 0.6)
        .sort((a, b) => b.deficit - a.deficit);
    } else if (spec.kind === "weighted-set") {
      const acc: Record<string, number> = {};
      for (const r of items) {
        const v = readWeighted(r.entry, spec.key);
        const w = presenceWeight(r.item);
        for (const t of spec.vocabulary) acc[t] = (acc[t] ?? 0) + (v[t] ?? 0) * w;
      }
      weightedSets[spec.key] = Object.fromEntries(
        spec.vocabulary.map((t) => [t, totalW ? (acc[t] ?? 0) / totalW : 0]),
      );
    }
  }
  return { distributions, weightedSets, gaps, itemCount: items.length };
}

/** Profile after giving `outgoing` away and receiving `incoming`. */
export function profileAfterTrade(
  plugin: CategoryPlugin,
  items: readonly ResolvedItem[],
  outgoing: ResolvedItem | null,
  incoming: ResolvedItem,
): CollectionProfile {
  const kept = outgoing ? items.filter((r) => r.item.id !== outgoing.item.id) : [...items];
  // The incoming item hasn't been rated yet; assume the user would like it.
  const received: ResolvedItem = {
    entry: incoming.entry,
    item: { ...incoming.item, rating: 4, availability: "keep" },
  };
  return buildProfile(plugin, [...kept, received]);
}

// ---------------------------------------------------------------------------
// Scoring a candidate item for a user
// ---------------------------------------------------------------------------

export type Grade = "A" | "B" | "C" | "D" | "F";

/**
 * Familiar: close to what you rate highly. Low risk, high preference match.
 * Balanced: keeps preference fit while increasing collection diversity.
 * Discovery: low similarity to your collection; new profiles, niche houses.
 */
export type RecommendationMode = "familiar" | "balanced" | "discovery";
export const RECOMMENDATION_MODES: readonly RecommendationMode[] = ["familiar", "balanced", "discovery"];

export interface CandidateScores {
  mode: RecommendationMode;
  /**
   * Closeness to the user's overall taste (rating-weighted profile of the
   * whole shelf), with a per-feature breakdown. This is the "Similarity"
   * users see.
   */
  similarity: SimilarityBreakdown;
  /** How well it fits what the user loves (0..1), via loved neighbors. */
  affinity: number;
  /** Closest single item already owned (for "closest on your shelf"). */
  nearest: { itemId: string; catalogId: string; similarity: SimilarityBreakdown } | null;
  /** How different it is from the shelf (0..1). */
  novelty: number;
  /** How much of it lands in under-covered categories (0..1). */
  gapFill: number;
  /** Liked-but-unexpected (0..1). Shown as "Something new you'll like". */
  serendipity: number;
  /** Category-specific exploration signal, e.g. niche house (0..1). */
  explorationBoost: number;
  /** Data confidence in the catalog entry. */
  certainty: number;
  certaintyGrade: Grade;
  /** Final score for the selected mode (0..1). */
  recommendation: number;
  /**
   * How much the user likes brands like this one (0..1): their ratings of
   * bottles from the same brand, 0.5 when they own nothing from it.
   */
  brandAffinity: number;
  /** Share of the candidate's notes/tags already on the shelf (0..1). */
  tagOverlap: number;
  /** Whether the user already owns something from this brand. */
  brandOwned: boolean;
  /**
   * Strategy "Preference Score" (0..1): how likely the user is to enjoy it.
   * Built from their ratings, similar notes and seasons, and brand preference.
   * Mode-independent: modes change how much it counts, not what it is.
   */
  preference: number;
  /**
   * Strategy "Discovery Score" (0..1): how much novelty it adds. Built from
   * note overlap, brand overlap, seasonal overlap / gaps and (for categories
   * that define one) the exploration signal such as niche houses.
   */
  discovery: number;
}

export interface ScoringOptions {
  /** Default "balanced". */
  mode?: RecommendationMode;
  /** Items to ignore (e.g. the one being traded away). */
  excludeItemIds?: readonly string[];
}

/** Data-confidence grade from the amount of community data behind an entry. */
export function certaintyFor(entry: CatalogEntry): { score: number; grade: Grade } {
  // log-scaled: ~50 data points -> 0.35, ~1k -> 0.65, ~10k -> 0.9
  const volume = clamp01(Math.log10(Math.max(1, entry.dataPoints)) / 4.5);
  const trust = entry.sourceTrust ?? 0.7;
  const score = clamp01(volume * 0.7 + trust * 0.3);
  const grade: Grade = score >= 0.8 ? "A" : score >= 0.65 ? "B" : score >= 0.5 ? "C" : score >= 0.35 ? "D" : "F";
  return { score, grade };
}

/** How much an item shapes "taste": loved items dominate, disliked ones don't count. */
const TASTE_WEIGHT: Record<number, number> = { 1: 0, 2: 0.25, 3: 1, 4: 2, 5: 3 };

/**
 * Similarity of a candidate to the user's overall taste: a rating-weighted
 * profile of the whole shelf, compared feature by feature.
 *  - weighted sets: cosine to the weighted centroid
 *  - distributions: Bhattacharyya to the weighted mean distribution
 *  - scalars: distance to the weighted mean
 *  - tags: share of the candidate's tags found in bottles rated 4+
 */
export function tasteSimilarity(
  plugin: CategoryPlugin,
  items: readonly ResolvedItem[],
  candidate: CatalogEntry,
): SimilarityBreakdown {
  let weights = items.map((r) => TASTE_WEIGHT[ratingOf(r.item)] ?? 1);
  if (weights.every((w) => w === 0)) weights = items.map(() => 1);
  const W = weights.reduce((a, b) => a + b, 0) || 1;
  const byFeature: Record<string, number> = {};
  let num = 0;
  let den = 0;

  for (const spec of plugin.features) {
    let s = 0;
    if (spec.kind === "weighted-set" || spec.kind === "distribution") {
      const keys = spec.kind === "weighted-set" ? spec.vocabulary : spec.categories;
      const read = (e: CatalogEntry) =>
        spec.kind === "distribution" ? readDistribution(e, spec) : readWeighted(e, spec.key);
      const centroid: Record<string, number> = {};
      items.forEach((r, i) => {
        const v = read(r.entry);
        for (const k of keys) centroid[k] = (centroid[k] ?? 0) + ((v[k] ?? 0) * weights[i]!) / W;
      });
      const c = read(candidate);
      if (spec.kind === "distribution") {
        s = distributionSimilarity(c, centroid, keys);
      } else {
        let dot = 0, na = 0, nb = 0;
        for (const k of keys) {
          dot += (c[k] ?? 0) * (centroid[k] ?? 0);
          na += (c[k] ?? 0) ** 2;
          nb += (centroid[k] ?? 0) ** 2;
        }
        s = na && nb ? dot / Math.sqrt(na * nb) : 0;
      }
    } else if (spec.kind === "scalar") {
      let mean = 0, wsum = 0;
      items.forEach((r, i) => {
        const x = readScalar(r.entry, spec.key);
        if (x !== undefined) { mean += x * weights[i]!; wsum += weights[i]!; }
      });
      const x = readScalar(candidate, spec.key);
      s = x === undefined || !wsum ? 0.5 : 1 - Math.abs(x - mean / wsum) / (spec.max - spec.min || 1);
    } else {
      const loved = items.filter((r) => ratingOf(r.item) >= 4);
      const pool = loved.length ? loved : items;
      const known = new Set(pool.flatMap((r) => readTags(r.entry, spec.key)));
      const tags = [...new Set(readTags(candidate, spec.key))];
      s = tags.length ? tags.filter((t) => known.has(t)).length / tags.length : 0;
    }
    byFeature[spec.key] = clamp01(s);
    num += clamp01(s) * spec.weight;
    den += spec.weight;
  }
  return { overall: den ? num / den : 0, byFeature };
}

/** Taste similarity between real products sits in ~0.3..0.9; stretch to 0..1. */
const stretchTaste = (x: number) => clamp01((x - 0.25) / 0.6);

export function scoreCandidate(
  plugin: CategoryPlugin,
  collection: readonly ResolvedItem[],
  candidate: CatalogEntry,
  opts: ScoringOptions = {},
): CandidateScores {
  const mode = opts.mode ?? "balanced";
  const excluded = new Set(opts.excludeItemIds ?? []);
  const owned = collection.filter((r) => !excluded.has(r.item.id));
  const { score: certainty, grade: certaintyGrade } = certaintyFor(candidate);
  const explorationBoost = clamp01(plugin.explorationBoost?.(candidate) ?? 0);
  const quality = candidate.communityRating ?? 0.6;

  if (!owned.length) {
    // Cold start: lean on community rating and data confidence.
    const base = mode === "discovery" ? 0.6 * quality + 0.4 * explorationBoost : quality;
    return {
      mode,
      similarity: { overall: 0, byFeature: {} },
      affinity: quality,
      nearest: null,
      novelty: 1,
      gapFill: 1,
      serendipity: quality,
      explorationBoost,
      certainty,
      certaintyGrade,
      recommendation: clamp01(base * 0.8 + certainty * 0.2),
      brandAffinity: 0.5,
      tagOverlap: 0,
      brandOwned: false,
      preference: quality,
      discovery: clamp01(0.85 + 0.15 * explorationBoost),
    };
  }

  const sims = owned
    .map((r) => ({ r, s: similarity(plugin, candidate, r.entry) }))
    .sort((a, b) => b.s.overall - a.s.overall);

  // Affinity: similarity to loved items, penalized by similarity to disliked.
  let pos = 0, posW = 0, neg = 0, negW = 0;
  for (const { r, s } of sims) {
    const centered = ratingOf(r.item) - 3;
    if (centered > 0) { pos += s.overall * centered; posW += centered; }
    else if (centered < 0) { neg += s.overall * -centered; negW += -centered; }
  }
  const likedSim = posW ? pos / posW : sims.reduce((a, x) => a + x.s.overall, 0) / sims.length;
  const dislikedSim = negW ? neg / negW : 0;
  const bestLiked = sims.find((x) => ratingOf(x.r.item) >= 4)?.s.overall ?? likedSim;
  const rawAffinity = 0.5 * likedSim + 0.5 * bestLiked - 0.6 * dislikedSim;
  const affinity = clamp01((rawAffinity - 0.15) / 0.55);

  const taste = tasteSimilarity(plugin, owned, candidate);
  const tasteFit = stretchTaste(taste.overall);

  // Novelty: far from both the closest bottles and the overall taste.
  const topK = sims.slice(0, Math.min(2, sims.length));
  const nearSim = topK.reduce((a, x) => a + x.s.overall, 0) / topK.length;
  const novelty = clamp01(1 - (0.5 * nearSim + 0.5 * taste.overall));

  const gapFill = computeGapFill(plugin, buildProfile(plugin, owned), candidate);

  // Serendipity = relevant AND unexpected. The geometric mean rewards
  // balance: a perfect clone (novelty 0) or a total stranger (affinity 0)
  // both score 0. Filling a gap adds a bonus.
  const serendipity = clamp01(
    Math.sqrt(Math.max(0, affinity) * novelty) * 1.25 * (0.75 + 0.25 * quality) + 0.2 * gapFill,
  );

  const fit = 0.5 * affinity + 0.5 * tasteFit;
  let recommendation: number;
  switch (mode) {
    case "familiar":
      // Low risk: close to loved bottles, well reviewed, well documented.
      recommendation = (0.85 * fit + 0.15 * quality) * (0.7 + 0.3 * certainty);
      break;
    case "balanced":
      // Keep preference fit, but reward diversity.
      recommendation = (0.5 * fit + 0.3 * gapFill + 0.2 * serendipity) * (0.85 + 0.15 * certainty);
      break;
    case "discovery":
      // Far from the shelf, still likable, niche houses get a nudge.
      recommendation = 0.4 * novelty + 0.3 * serendipity + 0.15 * explorationBoost + 0.15 * quality;
      break;
  }

  // Brand preference: centered ratings of bottles from the same brand.
  const sameBrand = owned.filter((r) => r.entry.brand === candidate.brand);
  const brandOwned = sameBrand.length > 0;
  const brandAffinity = brandOwned
    ? clamp01(sameBrand.reduce((a, r) => a + (ratingOf(r.item) - 1) / 4, 0) / sameBrand.length)
    : 0.5;
  const tagOverlap = computeTagOverlap(plugin, owned, candidate);

  // Preference: ratings-weighted closeness (notes, accords, seasons) + brand.
  const preference = clamp01(0.4 * affinity + 0.4 * tasteFit + 0.2 * brandAffinity);
  // Discovery: new notes, new brand, far from the shelf, fills a seasonal gap.
  const discovery = clamp01(
    0.35 * novelty +
      0.25 * (1 - tagOverlap) +
      0.15 * (brandOwned ? 0 : 1) +
      0.15 * gapFill +
      0.1 * explorationBoost,
  );

  const nearest = sims[0]!;
  return {
    mode,
    similarity: taste,
    affinity,
    nearest: { itemId: nearest.r.item.id, catalogId: nearest.r.entry.id, similarity: nearest.s },
    novelty,
    gapFill,
    serendipity,
    explorationBoost,
    certainty,
    certaintyGrade,
    recommendation: clamp01(recommendation),
    brandAffinity,
    tagOverlap,
    brandOwned,
    preference,
    discovery,
  };
}

/**
 * Share of the candidate's tags (notes) that already appear somewhere on the
 * shelf, averaged over the plugin's tag features (by weight).
 */
export function computeTagOverlap(
  plugin: CategoryPlugin,
  owned: readonly ResolvedItem[],
  candidate: CatalogEntry,
): number {
  let total = 0;
  let weight = 0;
  for (const spec of plugin.features) {
    if (spec.kind !== "tags") continue;
    const tags = new Set(readTags(candidate, spec.key));
    if (!tags.size) continue;
    const have = new Set(owned.flatMap((r) => readTags(r.entry, spec.key)));
    let shared = 0;
    for (const t of tags) if (have.has(t)) shared++;
    total += (shared / tags.size) * spec.weight;
    weight += spec.weight;
  }
  return weight ? total / weight : 0;
}

// ---------------------------------------------------------------------------
// Trade Compatibility Score (strategy formula)
// ---------------------------------------------------------------------------

export interface CompatibilityWeights {
  preference: number;
  value: number;
  discovery: number;
}

/**
 * Trade Compatibility Score weights per mode. Balanced is the strategy's MVP
 * formula (40 / 35 / 25). Familiar shifts weight to Preference, Discovery
 * shifts it to Discovery; Value always counts 35% so fairness never drops out.
 */
export const COMPATIBILITY_WEIGHTS: Record<RecommendationMode, CompatibilityWeights> = {
  familiar: { preference: 0.55, value: 0.35, discovery: 0.1 },
  balanced: { preference: 0.4, value: 0.35, discovery: 0.25 },
  discovery: { preference: 0.25, value: 0.35, discovery: 0.4 },
};

export interface Compatibility {
  preference: number;
  value: number;
  discovery: number;
  weights: CompatibilityWeights;
  /** Weighted sum, 0..1. */
  score: number;
}

export function compatibilityScore(
  scores: Pick<CandidateScores, "preference" | "discovery">,
  value: number,
  mode: RecommendationMode,
): Compatibility {
  const weights = COMPATIBILITY_WEIGHTS[mode];
  const score =
    weights.preference * scores.preference + weights.value * value + weights.discovery * scores.discovery;
  return { preference: scores.preference, value, discovery: scores.discovery, weights, score: clamp01(score) };
}

/**
 * Share of the candidate's mass that lands in categories the collection is
 * short on, scaled so a candidate entirely in an empty category scores 1.
 * Averaged over all distribution features.
 */
export function computeGapFill(
  plugin: CategoryPlugin,
  profile: CollectionProfile,
  candidate: CatalogEntry,
): number {
  const specs = plugin.features.filter((f): f is DistributionFeature => f.kind === "distribution");
  if (!specs.length || profile.itemCount === 0) return 0;
  let total = 0;
  let weight = 0;
  for (const spec of specs) {
    const even = 1 / spec.categories.length;
    const have = profile.distributions[spec.key] ?? {};
    const cand = readDistribution(candidate, spec);
    let s = 0;
    for (const c of spec.categories) s += (cand[c] ?? 0) * Math.max(0, even - (have[c] ?? 0));
    total += (s / even) * spec.weight;
    weight += spec.weight;
  }
  return clamp01(total / weight);
}

/** Tags of the radar feature sorted by how dominant they are in a profile. */
export function dominantTags(
  spec: WeightedSetFeature,
  values: Readonly<Record<string, number>>,
  n = 3,
): string[] {
  return [...spec.vocabulary].sort((a, b) => (values[b] ?? 0) - (values[a] ?? 0)).slice(0, n);
}
