import { toVector, vectorLayout } from "./features";
import type { CatalogEntry, CategoryPlugin } from "./types";

export interface MapPoint {
  id: string;
  x: number;
  y: number;
}

export interface AxisMeaning {
  /** Dimension labels pulling toward the negative end of the axis. */
  negative: string[];
  positive: string[];
}

export interface Projection {
  points: MapPoint[];
  /**
   * In screen terms: axes[0].negative = left, .positive = right;
   * axes[1].negative = top, .positive = bottom.
   */
  axes: [AxisMeaning, AxisMeaning];
  /** Project any entry (e.g. a new listing) into the same space. */
  project(entry: CatalogEntry): { x: number; y: number };
}

/**
 * 2-D PCA of the catalog's feature vectors, via power iteration with deflation.
 * Deterministic (fixed init), dependency-free, and fast for catalogs up to
 * ~100k entries. Points are scaled to roughly -1..1.
 *
 * PCA is chosen over t-SNE/UMAP on purpose: its axes are linear and can be
 * labeled ("fresh <-> warm"), and new items project without refitting, so the
 * map doesn't reshuffle every time a bottle is listed.
 */
export function projectCatalog(
  plugin: CategoryPlugin,
  entries: readonly CatalogEntry[],
): Projection {
  const { dims } = vectorLayout(plugin);
  const X = entries.map((e) => toVector(plugin, e));
  const d = dims.length;
  const mean = new Array<number>(d).fill(0);
  for (const row of X) for (let j = 0; j < d; j++) mean[j]! += row[j]! / X.length;
  const C = X.map((row) => row.map((v, j) => v - mean[j]!));

  const components: number[][] = [];
  const residual = C.map((r) => [...r]);
  for (let k = 0; k < 2; k++) {
    let v = Array.from({ length: d }, (_, j) => 1 / Math.sqrt(d) + (j % (k + 2)) * 1e-3);
    for (let iter = 0; iter < 200; iter++) {
      // w = X^T X v
      const xv = residual.map((r) => r.reduce((s, x, j) => s + x * v[j]!, 0));
      const w = new Array<number>(d).fill(0);
      residual.forEach((r, i) => r.forEach((x, j) => (w[j]! += x * xv[i]!)));
      const n = Math.hypot(...w) || 1;
      const next = w.map((x) => x / n);
      const delta = next.reduce((s, x, j) => s + Math.abs(x - v[j]!), 0);
      v = next;
      if (delta < 1e-9) break;
    }
    // Sign convention: make the largest loading positive so axes are stable.
    const maxIdx = v.reduce((bi, x, i) => (Math.abs(x) > Math.abs(v[bi]!) ? i : bi), 0);
    if (v[maxIdx]! < 0) v = v.map((x) => -x);
    components.push(v);
    for (const r of residual) {
      const p = r.reduce((s, x, j) => s + x * v[j]!, 0);
      for (let j = 0; j < d; j++) r[j]! -= p * v[j]!;
    }
  }

  const raw = C.map((r) => components.map((c) => r.reduce((s, x, j) => s + x * c[j]!, 0)));
  const scale = Math.max(1e-9, ...raw.flat().map(Math.abs));

  const projectVec = (vec: number[]) => {
    const c = vec.map((v, j) => v - mean[j]!);
    const [x, y] = components.map((comp) => c.reduce((s, v, j) => s + v * comp[j]!, 0) / scale);
    return { x: x!, y: -y! }; // screen y grows downward
  };

  const axes = components.map((comp, k) => {
    const ranked = comp.map((w, j) => ({ w: k === 1 ? -w : w, label: dims[j]! }));
    ranked.sort((a, b) => a.w - b.w);
    return {
      negative: ranked.slice(0, 3).filter((r) => r.w < 0).map((r) => r.label),
      positive: ranked.slice(-3).reverse().filter((r) => r.w > 0).map((r) => r.label),
    };
  }) as [AxisMeaning, AxisMeaning];

  return {
    points: entries.map((e, i) => ({ id: e.id, x: raw[i]![0]! / scale, y: -raw[i]![1]! / scale })),
    axes,
    project: (entry) => projectVec(toVector(plugin, entry)),
  };
}
