/**
 * The ONLY file in the web app that knows which product category is active.
 * To launch a new category, add a package exposing the same shape
 * (plugin + data loader + labels) and swap the import here.
 */
import {
  ACCORD_DESCRIPTIONS,
  ACCORD_LABELS,
  exampleNotes,
  fragrancePlugin,
  loadSeed,
  toCollectionRow,
  toOwnedItem,
  type Accord,
  type CollectionRow,
} from "@qzips/category-fragrance";
import { AccordIcon, hasAccordIcon } from "@/components/fragrance/AccordIcon";
import { SEASON_STYLE, SeasonIcon } from "@/components/fragrance/SeasonIcon";
import type { CatalogEntry, DistributionFeature } from "@qzips/core";
import { readDistribution } from "@qzips/core";

export const plugin = fragrancePlugin;
export const loadData = loadSeed;

/** Saved inventory rows <-> core items (the DB table is the category's own). */
export type InventoryRow = CollectionRow;
export const rowToItem = toOwnedItem;
export const itemToRow = toCollectionRow;

const CATEGORY_LABELS: Record<string, Record<string, string>> = {
  accords: ACCORD_LABELS,
  seasons: { spring: "Spring", summer: "Summer", fall: "Fall", winter: "Winter" },
  gender: { masculine: "Masculine", feminine: "Feminine" },
};

/** "accords:musky" -> "Musky / Powdery", "seasons:summer" -> "Summer". */
export function labelFor(featureKey: string, category?: string): string {
  if (!category) {
    const spec = plugin.features.find((f) => f.key === featureKey);
    return spec?.label ?? featureKey;
  }
  return CATEGORY_LABELS[featureKey]?.[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

export function labelDim(dim: string): string {
  const [key, cat] = dim.split(":");
  return labelFor(key!, cat);
}

/** Copy for the three recommendation modes. */
export const MODE_COPY = {
  familiar: {
    label: "Familiar",
    goal: "Close to what you rate highly",
    detail: "Low risk · high preference match",
  },
  balanced: {
    label: "Balanced",
    goal: "Your taste, more variety",
    detail: "Keeps preference fit · adds diversity",
  },
  discovery: {
    label: "Discovery",
    goal: "Unlike anything on your shelf",
    detail: "New scent profiles · niche houses",
  },
} as const;

/** Short descriptor line under an item name. */
export function itemSubtitle(meta: Readonly<Record<string, string | number>> | undefined): string {
  if (!meta) return "";
  return [meta.concentration, meta.gender, meta.tier].filter(Boolean).join(" · ");
}

/** Plain-language description of a feature (e.g. "accords"). */
export function featureDescription(featureKey: string): string | undefined {
  return plugin.features.find((f) => f.key === featureKey)?.description;
}

/** Description of one category value, e.g. accords:woody. */
export function describeCategory(featureKey: string, category: string): string | undefined {
  if (featureKey === "accords") {
    const a = category as Accord;
    const examples = exampleNotes(a, 4);
    return `${ACCORD_DESCRIPTIONS[a]}${examples.length ? ` Notes like ${examples.join(", ")}.` : ""}`;
  }
  return undefined;
}

/** Picture for a category value, if the category has one (accords do). */
export function CategoryIcon({ featureKey, category, size = 20, x, y }: { featureKey: string; category: string; size?: number; x?: number; y?: number }) {
  if (featureKey !== "accords" || !hasAccordIcon(category)) return null;
  return <AccordIcon accord={category} size={size} x={x} y={y} />;
}

/** Radar props for a weighted-set feature: per-axis picture and description. */
export function axisExtras(featureKey: string) {
  return {
    // The picture only shows inside each axis's tooltip, to keep the chart clean.
    iconFor: (axis: string) => <CategoryIcon featureKey={featureKey} category={axis} size={34} />,
    describe: (axis: string) => describeCategory(featureKey, axis),
  };
}

/** Accord name as a chip. */
export function CategoryChip({ featureKey, category }: { featureKey: string; category: string }) {
  return <span className="note">{labelFor(featureKey, category)}</span>;
}

// ---------------------------------------------------------------------------
// Seasons, trust, price: scorecard facts
// ---------------------------------------------------------------------------

export const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;

/** Props for SeasonWheel: each season's color and icon. */
export function seasonExtras() {
  return {
    colorFor: (c: string) => SEASON_STYLE[c]?.color ?? "var(--mine)",
    iconFor: (c: string, x: number, y: number, size: number) => <SeasonIcon season={c} x={x} y={y} size={size} />,
  };
}

export function seasonStyle(c: string) {
  return SEASON_STYLE[c];
}

/** The season a distribution leans to most, or null if it's even ("all-season"). */
export function mainSeason(dist: Readonly<Record<string, number>>): string | null {
  const ranked = Object.entries(dist).sort((a, b) => b[1] - a[1]);
  const [top] = ranked;
  if (!top || top[1] < 0.3) return null;
  return top[0];
}

export function mainSeasonOf(entry: CatalogEntry) {
  return mainSeason(readDistribution(entry, wheelSpec));
}

export { SeasonIcon };

/** Brand trust grade from the brand's 0-100 trust score. */
export function trustGrade(entry: CatalogEntry): { grade: "A" | "B" | "C" | "D" | "F"; score: number } | null {
  if (entry.sourceTrust === undefined) return null;
  const score = Math.round(entry.sourceTrust * 100);
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  return { grade, score };
}

const ML_PER_FL_OZ = 29.5735;

/** Retail price, reference size and retail price per fluid ounce. */
export function retailFacts(entry: CatalogEntry) {
  const oz = entry.retailSize / ML_PER_FL_OZ;
  return {
    price: entry.retailPrice,
    sizeMl: entry.retailSize,
    sizeOz: Math.round(oz * 10) / 10,
    perOz: oz > 0 ? entry.retailPrice / oz : 0,
  };
}
