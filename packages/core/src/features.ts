import type {
  CatalogEntry,
  CategoryPlugin,
  DistributionFeature,
  DistributionValue,
  FeatureSpec,
  TagListValue,
  WeightedSetValue,
} from "./types";

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------------------------------------------------------------------------
// Reading feature values safely
// ---------------------------------------------------------------------------

export function readWeighted(entry: CatalogEntry, key: string): WeightedSetValue {
  const v = entry.features[key];
  return v && typeof v === "object" && !Array.isArray(v) ? (v as WeightedSetValue) : {};
}

/** Distribution normalized to sum 1 over the spec's categories. */
export function readDistribution(
  entry: CatalogEntry,
  spec: DistributionFeature,
): Record<string, number> {
  const raw = readWeighted(entry, spec.key);
  return normalizeDistribution(raw, spec.categories);
}

export function normalizeDistribution(
  raw: Readonly<Record<string, number>>,
  categories: readonly string[],
): Record<string, number> {
  let total = 0;
  for (const c of categories) total += Math.max(0, raw[c] ?? 0);
  const out: Record<string, number> = {};
  for (const c of categories) {
    out[c] = total > 0 ? Math.max(0, raw[c] ?? 0) / total : 1 / categories.length;
  }
  return out;
}

export function readScalar(entry: CatalogEntry, key: string): number | undefined {
  const v = entry.features[key];
  return typeof v === "number" ? v : undefined;
}

/** All tags, flattened across groups. */
export function readTags(entry: CatalogEntry, key: string): string[] {
  const v = entry.features[key] as TagListValue | undefined;
  if (!v) return [];
  if (Array.isArray(v)) return [...v];
  return Object.values(v as Record<string, readonly string[]>).flat();
}

export function readTagGroups(
  entry: CatalogEntry,
  key: string,
): Record<string, readonly string[]> {
  const v = entry.features[key] as TagListValue | undefined;
  if (!v) return {};
  if (Array.isArray(v)) return { all: v };
  return v as Record<string, readonly string[]>;
}

// ---------------------------------------------------------------------------
// Per-feature similarity (all in 0..1)
// ---------------------------------------------------------------------------

function cosine(a: WeightedSetValue, b: WeightedSetValue, vocab: readonly string[]) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const k of vocab) {
    const x = a[k] ?? 0;
    const y = b[k] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Distribution similarity: Bhattacharyya coefficient rescaled so 0.5 -> 0.
 * Raw BC is too forgiving for vote-style data spread over every category
 * (a 90%-summer scent still scores ~0.8 against a winter shelf).
 */
export function distributionSimilarity(
  p: Readonly<Record<string, number>>,
  q: Readonly<Record<string, number>>,
  cats: readonly string[],
) {
  let s = 0;
  for (const c of cats) s += Math.sqrt((p[c] ?? 0) * (q[c] ?? 0));
  return clamp01((s - 0.5) / 0.5);
}

function jaccard(a: readonly string[], b: readonly string[]) {
  if (!a.length && !b.length) return 0;
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export function featureSimilarity(spec: FeatureSpec, a: CatalogEntry, b: CatalogEntry): number {
  switch (spec.kind) {
    case "weighted-set":
      return cosine(readWeighted(a, spec.key), readWeighted(b, spec.key), spec.vocabulary);
    case "distribution":
      return distributionSimilarity(readDistribution(a, spec), readDistribution(b, spec), spec.categories);
    case "scalar": {
      const x = readScalar(a, spec.key);
      const y = readScalar(b, spec.key);
      if (x === undefined || y === undefined) return 0.5;
      return 1 - Math.abs(x - y) / (spec.max - spec.min || 1);
    }
    case "tags":
      return jaccard(readTags(a, spec.key), readTags(b, spec.key));
  }
}

export interface SimilarityBreakdown {
  overall: number;
  /** featureKey -> 0..1 similarity on that feature. */
  byFeature: Record<string, number>;
}

/**
 * Weighted mean of per-feature similarities. Kept as a breakdown so the UI can
 * explain *why* two items are similar (same accords, different seasons...).
 */
export function similarity(
  plugin: CategoryPlugin,
  a: CatalogEntry,
  b: CatalogEntry,
): SimilarityBreakdown {
  const byFeature: Record<string, number> = {};
  let num = 0;
  let den = 0;
  for (const spec of plugin.features) {
    const s = featureSimilarity(spec, a, b);
    byFeature[spec.key] = s;
    num += s * spec.weight;
    den += spec.weight;
  }
  return { overall: den ? num / den : 0, byFeature };
}

// ---------------------------------------------------------------------------
// Dense vectors (for projection / scent map)
// ---------------------------------------------------------------------------

export interface VectorLayout {
  /** Human label for each dimension, e.g. "accords:woody". */
  dims: string[];
}

export function vectorLayout(plugin: CategoryPlugin): VectorLayout {
  const dims: string[] = [];
  for (const spec of plugin.features) {
    if (spec.kind === "weighted-set") for (const v of spec.vocabulary) dims.push(`${spec.key}:${v}`);
    else if (spec.kind === "distribution") for (const c of spec.categories) dims.push(`${spec.key}:${c}`);
    else if (spec.kind === "scalar") dims.push(spec.key);
  }
  return { dims };
}

/**
 * Dense vector of an entry. Each feature block is L2-normalized then scaled by
 * sqrt(weight), so the squared distance is a weighted sum of block distances.
 * Tag lists are skipped (too sparse for a useful projection).
 */
export function toVector(plugin: CategoryPlugin, entry: CatalogEntry): number[] {
  const out: number[] = [];
  for (const spec of plugin.features) {
    const w = Math.sqrt(spec.weight);
    if (spec.kind === "weighted-set" || spec.kind === "distribution") {
      const keys = spec.kind === "weighted-set" ? spec.vocabulary : spec.categories;
      const raw =
        spec.kind === "distribution" ? readDistribution(entry, spec) : readWeighted(entry, spec.key);
      const block = keys.map((k) => raw[k] ?? 0);
      const norm = Math.hypot(...block) || 1;
      for (const x of block) out.push((x / norm) * w);
    } else if (spec.kind === "scalar") {
      const x = readScalar(entry, spec.key);
      const t = x === undefined ? 0.5 : (x - spec.min) / (spec.max - spec.min || 1);
      out.push((t - 0.5) * w);
    }
  }
  return out;
}
