import {
  clamp01,
  normalizeDistribution,
  readDistribution,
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

export interface CandidateScores {
  /** How well it fits what the user loves (0..1). */
  affinity: number;
  /** Closest match already owned, with its similarity breakdown. */
  nearest: { itemId: string; catalogId: string; similarity: SimilarityBreakdown } | null;
  /** 1 - similarity to the closest few owned items (0..1). */
  novelty: number;
  /** How much of it lands in under-covered categories (0..1). */
  gapFill: number;
  /** Liked-but-unexpected (0..1). Internal score from the plan. */
  serendipity: number;
  /** Data confidence in the catalog entry. */
  certainty: number;
  certaintyGrade: Grade;
  /** Final blended recommendation score (0..1). */
  recommendation: number;
}

export interface ScoringOptions {
  /** 0 = familiar (more of what I love) .. 1 = adventurous. Default 0.35. */
  explore?: number;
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

export function scoreCandidate(
  plugin: CategoryPlugin,
  collection: readonly ResolvedItem[],
  candidate: CatalogEntry,
  opts: ScoringOptions = {},
): CandidateScores {
  const explore = opts.explore ?? 0.35;
  const excluded = new Set(opts.excludeItemIds ?? []);
  const owned = collection.filter((r) => !excluded.has(r.item.id));
  const { score: certainty, grade: certaintyGrade } = certaintyFor(candidate);

  if (!owned.length) {
    // Cold start: lean on community rating and data confidence.
    const base = candidate.communityRating ?? 0.6;
    return {
      affinity: base,
      nearest: null,
      novelty: 1,
      gapFill: 1,
      serendipity: base,
      certainty,
      certaintyGrade,
      recommendation: clamp01(base * 0.8 + certainty * 0.2),
    };
  }

  const sims = owned
    .map((r) => ({ r, s: similarity(plugin, candidate, r.entry) }))
    .sort((a, b) => b.s.overall - a.s.overall);

  // Affinity: similarity to loved items, penalized by similarity to disliked.
  let pos = 0;
  let posW = 0;
  let neg = 0;
  let negW = 0;
  for (const { r, s } of sims) {
    const centered = ratingOf(r.item) - 3;
    if (centered > 0) {
      pos += s.overall * centered;
      posW += centered;
    } else if (centered < 0) {
      neg += s.overall * -centered;
      negW += -centered;
    }
  }
  const likedSim = posW ? pos / posW : sims.reduce((a, x) => a + x.s.overall, 0) / sims.length;
  const dislikedSim = negW ? neg / negW : 0;
  // Use the best liked match too, so one strong neighbor counts.
  const bestLiked = sims.find((x) => ratingOf(x.r.item) >= 4)?.s.overall ?? likedSim;
  const rawAffinity = 0.5 * likedSim + 0.5 * bestLiked - 0.6 * dislikedSim;
  // Similarities between real products sit in ~0.2..0.8; stretch to 0..1.
  const affinity = clamp01((rawAffinity - 0.15) / 0.55);

  const topK = sims.slice(0, Math.min(2, sims.length));
  const novelty = clamp01(1 - topK.reduce((a, x) => a + x.s.overall, 0) / topK.length);

  const gapFill = computeGapFill(plugin, buildProfile(plugin, owned), candidate);

  // Serendipity = relevant AND unexpected. The geometric mean rewards
  // balance: a perfect clone (novelty 0) or a total stranger (affinity 0)
  // both score 0. Filling a gap adds a bonus.
  const quality = candidate.communityRating ?? 0.6;
  const serendipity = clamp01(
    Math.sqrt(Math.max(0, affinity) * novelty) * 1.25 * (0.75 + 0.25 * quality) + 0.2 * gapFill,
  );

  const familiar = affinity;
  const adventurous = 0.65 * serendipity + 0.35 * gapFill;
  const blended = (1 - explore) * familiar + explore * adventurous;
  const recommendation = clamp01(blended * (0.85 + 0.15 * certainty));

  const nearest = sims[0]!;
  return {
    affinity,
    nearest: { itemId: nearest.r.item.id, catalogId: nearest.r.entry.id, similarity: nearest.s },
    novelty,
    gapFill,
    serendipity,
    certainty,
    certaintyGrade,
    recommendation,
  };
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
