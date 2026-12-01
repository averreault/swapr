/**
 * What a product category gives the web app, on top of its core plugin:
 * data loading, wording, colors, pictures and the few facts that only make
 * sense for that product (retail per fl oz for fragrance; vintage, region and
 * drinking window for wine).
 *
 * Components never import a category directly. They go through lib/category,
 * which picks the active CategoryUI. To add a category: build a package with a
 * CategoryPlugin and a seed loader, write one of these, and register it in
 * lib/category.tsx and lib/categories.ts.
 */
import type { CatalogEntry, CategoryPlugin, OwnedItem, PriceComp, RecommendationMode, User } from "@qzips/core";
import type { CollectionRow } from "@qzips/category-fragrance";
import type { CellarRow } from "@qzips/category-wine";
import type { ComponentType, ReactNode } from "react";
import type { CategoryId } from "@/lib/categories";

/** A saved inventory row in the category's own table shape. */
export type InventoryRow = CollectionRow | CellarRow;

export interface LoadedData {
  entries: CatalogEntry[];
  catalog: Map<string, CatalogEntry>;
  users: User[];
  itemsByUser: Map<string, OwnedItem[]>;
  comps: PriceComp[];
  rows: { collection: readonly InventoryRow[] };
}

export interface WheelStyle {
  color: string;
  wash: string;
  label: string;
}

export interface CategoryUI {
  id: CategoryId;
  plugin: CategoryPlugin;
  loadData(): LoadedData;

  /** Saved rows <-> core items. `rowIdKey` names the row's id column. */
  rowToItem(row: InventoryRow): OwnedItem;
  itemToRow(item: OwnedItem): InventoryRow;
  rowIdKey: string;

  words: {
    /** The swappable word in the logo: "scent" swapr, "wine" swapr. */
    logo: string;
    /** Where your items live: "shelf", "cellar". */
    shelf: string;
    /** The catalog product, for form labels: "Fragrance", "Wine". */
    product: string;
    /** Map title: "Scent map", "Flavor map". */
    map: string;
    /** Radar feature in the plural: "accords", "flavors". */
    radar: string;
    /** "fill", "condition": what inspection checks. */
    condition: string;
    /** How used items are valued, for the Value explainer. */
    valueBasis: string;
  };

  /** Display names per feature, e.g. accords: { musky: "Musky / Powdery" }. */
  featureLabels: Record<string, Record<string, string>>;
  modeCopy: Record<RecommendationMode, { label: string; goal: string; detail: string }>;
  /** Short descriptor line under an item name. */
  itemSubtitle(meta: CatalogEntry["meta"]): string;
  /** Description of one category value, e.g. accords:woody. */
  describeCategory(featureKey: string, category: string): string | undefined;
  /** Picture for a category value, if the category has one. */
  categoryIcon?(featureKey: string, category: string, size: number, x?: number, y?: number): ReactNode;
  /** Decorative tint for a radar category (card headers, bottle liquid). */
  tint(category: string): string;
  /** Color for one tag (note chips). */
  noteColor(note: string): string;
  /** Tag group display names: middle -> "Heart", tertiary -> "Aged". */
  groupLabels: Record<string, string>;

  /** The wheel feature (seasons, food pairings): colors, icons and copy. */
  wheel: {
    style(category: string): WheelStyle | undefined;
    icon(category: string, size: number, x?: number, y?: number): ReactNode;
    /** Badge on a single item: "Best in" summer, "Best with" red meat. */
    badgePrefix: string;
    /** Badge on a shelf: "Your shelf leans" summer. */
    shelfPrefix: string;
    /** Badge when nothing stands out: "All-season", "Versatile". */
    allLabel: string;
    /** Taste summary: "Woody · Amber, mostly fall". */
    summaryPrefix: string;
    info: { title: string; body: ReactNode };
  };

  /** How much of an item someone has (size × fill), in words and in forms. */
  amount: {
    text(item: Pick<OwnedItem, "size" | "fill">): string;
    sizeLabel: string;
    fillLabel: string;
    sizeDefault: number;
    sizeMax: number;
    /** A pro for "Why this trade", e.g. "Mostly full: about 90% left". */
    pro(fill: number): string | null;
  };

  /** Generated picture of the item. */
  Art: ComponentType<{ entry: CatalogEntry; fill?: number; size?: number; count?: number }>;
  /** Price facts on the scorecard. */
  RetailLine: ComponentType<{ entry: CatalogEntry }>;
  /** Extra scorecard facts (wine: vintage, region, grapes, drinking window). */
  ExtraFacts?: ComponentType<{ entry: CatalogEntry }>;
  /** Rows for the Compare table: price, size, type... */
  compareRows(entry: CatalogEntry): { label: string; value: string }[];
  /** Category-specific pros for "Why this trade". */
  extraPros?(entry: CatalogEntry, item: OwnedItem): string[];
  /** Default pair on Compare (by entry name). */
  compareDefaults: [string, string];
}
