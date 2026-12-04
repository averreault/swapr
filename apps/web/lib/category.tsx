/**
 * The ONLY place the web app picks a product category. Every component imports
 * category facts from here, never from a category package, so the same screens
 * run fragrance (scent swapr) or wine (wine swapr).
 *
 * The active category is chosen once per page load (see lib/categories.ts);
 * the logo's category word switches it.
 */
import type { CatalogEntry, DistributionFeature, OwnedItem } from "@qzips/core";
import { readDistribution } from "@qzips/core";
import { fragranceUI } from "@/categories/fragrance";
import type { CategoryUI, InventoryRow } from "@/categories/types";
import { wineUI } from "@/categories/wine";
import { readActiveCategory, type CategoryId } from "./categories";

const REGISTRY: Record<CategoryId, CategoryUI> = { fragrance: fragranceUI, wine: wineUI };

/** The active category's UI. */
export const ui: CategoryUI = REGISTRY[readActiveCategory()];

export type { InventoryRow };
export const plugin = ui.plugin;
export const loadData = ui.loadData;
export const words = ui.words;

/** Saved inventory rows <-> core items (the DB table is the category's own). */
export const rowToItem = ui.rowToItem;
export const itemToRow = ui.itemToRow;
export const rowIdOf = (row: InventoryRow) => String((row as unknown as Record<string, unknown>)[ui.rowIdKey] ?? "");
export const withRowId = (row: Omit<InventoryRow, never>, id: string): InventoryRow => ({ ...row, [ui.rowIdKey]: id }) as InventoryRow;
export const withoutRowId = (row: InventoryRow) => {
  const { [ui.rowIdKey]: _id, ...rest } = row as unknown as Record<string, unknown>;
  return rest as unknown as Omit<InventoryRow, "bottle_id" | "cellar_id">;
};

/** "accords:musky" -> "Musky / Powdery", "pairings:redmeat" -> "Red meat". */
export function labelFor(featureKey: string, category?: string): string {
  if (!category) {
    const spec = plugin.features.find((f) => f.key === featureKey);
    return spec?.label ?? featureKey;
  }
  return ui.featureLabels[featureKey]?.[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

export function labelDim(dim: string): string {
  const [key, cat] = dim.split(":");
  return labelFor(key!, cat);
}

/** Copy for the three recommendation modes. */
export const MODE_COPY = ui.modeCopy;

/** Short descriptor line under an item name. */
export const itemSubtitle = ui.itemSubtitle;

/** How much of an item someone has: "80% of 100 ml", "3 bottles · 98% condition". */
export const amountText = (item: Pick<OwnedItem, "size" | "fill">) => ui.amount.text(item);

/** Plain-language description of a feature (e.g. "accords"). */
export function featureDescription(featureKey: string): string | undefined {
  return plugin.features.find((f) => f.key === featureKey)?.description;
}

/** Description of one category value, e.g. accords:woody. */
export const describeCategory = ui.describeCategory;

/** Picture for a category value, if the category has one (fragrance accords do). */
export function CategoryIcon({ featureKey, category, size = 20, x, y }: { featureKey: string; category: string; size?: number; x?: number; y?: number }) {
  return <>{ui.categoryIcon?.(featureKey, category, size, x, y) ?? null}</>;
}

/** Radar props for a weighted-set feature: per-axis picture and description. */
export function axisExtras(featureKey: string) {
  return {
    // The picture only shows inside each axis's tooltip, to keep the chart clean.
    iconFor: ui.categoryIcon ? (axis: string) => <CategoryIcon featureKey={featureKey} category={axis} size={34} /> : undefined,
    describe: (axis: string) => describeCategory(featureKey, axis),
  };
}

/** Radar category name as a chip. */
export function CategoryChip({ featureKey, category }: { featureKey: string; category: string }) {
  return <span className="note">{labelFor(featureKey, category)}</span>;
}

// ---------------------------------------------------------------------------
// The wheel feature (seasons / food pairings)
// ---------------------------------------------------------------------------

export const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;
export const wheel = ui.wheel;

/** Props for the wheel chart: each category's color and icon. */
export function wheelExtras() {
  return {
    colorFor: (c: string) => wheel.style(c)?.color ?? "var(--mine)",
    iconFor: (c: string, x: number, y: number, size: number) => wheel.icon(c, size, x, y),
  };
}

export function wheelStyle(c: string) {
  return wheel.style(c);
}

/** The category a distribution leans to most, or null if it's even. */
export function mainWheelCategory(dist: Readonly<Record<string, number>>): string | null {
  const ranked = Object.entries(dist).sort((a, b) => b[1] - a[1]);
  const [top] = ranked;
  if (!top || top[1] < 0.3) return null;
  return top[0];
}

export function mainWheelCategoryOf(entry: CatalogEntry) {
  return mainWheelCategory(readDistribution(entry, wheelSpec));
}

export function WheelIcon({ category, size = 18, x, y }: { category: string; size?: number; x?: number; y?: number }) {
  return <>{wheel.icon(category, size, x, y)}</>;
}

/** Brand trust grade from the brand's 0-100 trust score. */
export function trustGrade(entry: CatalogEntry): { grade: "A" | "B" | "C" | "D" | "F"; score: number } | null {
  if (entry.sourceTrust === undefined) return null;
  const score = Math.round(entry.sourceTrust * 100);
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  return { grade, score };
}
