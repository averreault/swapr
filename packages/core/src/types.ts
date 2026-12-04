/**
 * Category-agnostic domain model.
 *
 * Nothing in this package knows about fragrance. A product category (fragrance,
 * sneakers, vinyl, watches...) plugs in by supplying a `CategoryPlugin`: the
 * feature schema that describes its items, its valuation parameters, and its
 * catalog. Every scoring, matching and visualization helper works off that schema.
 */

// ---------------------------------------------------------------------------
// Feature schema: how a category describes its items
// ---------------------------------------------------------------------------

/**
 * A bag of weighted tags drawn from a fixed vocabulary, e.g. fragrance accords
 * ("woody": 0.8, "citrus": 0.3) or sneaker materials. Values are 0..1.
 */
export interface WeightedSetFeature {
  kind: "weighted-set";
  key: string;
  label: string;
  /** Plain-language explanation shown in info tooltips. */
  description?: string;
  vocabulary: readonly string[];
  /** Relative importance in the similarity vector. */
  weight: number;
}

/**
 * A distribution over a fixed set of categories that sums to ~1, e.g. the
 * seasons a fragrance suits. `cyclic` marks categories that wrap around
 * (seasons, hours) so visualizations can draw them as a wheel.
 */
export interface DistributionFeature {
  kind: "distribution";
  key: string;
  label: string;
  /** Plain-language explanation shown in info tooltips. */
  description?: string;
  categories: readonly string[];
  cyclic?: boolean;
  weight: number;
}

/** A bounded number, e.g. longevity on a 1..5 scale. */
export interface ScalarFeature {
  kind: "scalar";
  key: string;
  label: string;
  /** Plain-language explanation shown in info tooltips. */
  description?: string;
  min: number;
  max: number;
  weight: number;
}

/**
 * Free-form tags that are too sparse for the vector (e.g. individual notes).
 * They are compared by overlap (Jaccard) and shown in the UI, and contribute
 * to similarity through `weight` as a separate term.
 */
export interface TagListFeature {
  kind: "tags";
  key: string;
  label: string;
  /** Plain-language explanation shown in info tooltips. */
  description?: string;
  /** Optional named groups, e.g. top / heart / base notes. */
  groups?: readonly string[];
  weight: number;
}

export type FeatureSpec =
  | WeightedSetFeature
  | DistributionFeature
  | ScalarFeature
  | TagListFeature;

export type WeightedSetValue = Readonly<Record<string, number>>;
export type DistributionValue = Readonly<Record<string, number>>;
/** Tag lists are either flat or grouped (group name -> tags). */
export type TagListValue = readonly string[] | Readonly<Record<string, readonly string[]>>;
export type FeatureValue = WeightedSetValue | DistributionValue | number | TagListValue;

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

/** A product as it exists in the world, independent of anyone owning it. */
export interface CatalogEntry {
  id: string;
  categoryId: string;
  name: string;
  brand: string;
  year?: number;
  /** Keyed by FeatureSpec.key. */
  features: Readonly<Record<string, FeatureValue>>;
  /** Reference retail price for `retailSize` units, in the platform currency. */
  retailPrice: number;
  retailSize: number;
  /**
   * How much aggregated community data backs this entry (review count or
   * similar). Drives the A-F data-confidence grade.
   */
  dataPoints: number;
  /** Community rating normalized to 0..1, if known. */
  communityRating?: number;
  /** 0..1 trust in the source/brand (e.g. clone houses, review brigading). */
  sourceTrust?: number;
  /** Display-only attributes (concentration, gender, tier...). */
  meta?: Readonly<Record<string, string | number>>;
  description?: string;
  imageUrl?: string;
  /**
   * Where to buy this item new, best first (discounters before the brand's
   * own store). Empty or missing means no verified place was found.
   */
  buyNew?: readonly PurchaseLink[];
}

/** A verified place to buy an item new. */
export interface PurchaseLink {
  /** Shown to users, e.g. "Jomashop", "FragranceNet", "Dior". */
  retailer: string;
  /** "discounter" (lower prices) or "brand" (the brand's own store). */
  kind: "discounter" | "brand";
  url: string;
}

/** An observed resale (or ask) used to value used items. */
export interface PriceComp {
  catalogId: string;
  /** Price per unit (e.g. per ml) actually paid. */
  pricePerUnit: number;
  /** Fill/condition of the comp item, 0..1. */
  fill: number;
  observedAt: string;
  source: string;
}

// ---------------------------------------------------------------------------
// Users and the things they own
// ---------------------------------------------------------------------------

export type Availability = "want-to-trade" | "open-to-trade" | "keep";

export interface User {
  id: string;
  displayName: string;
  /** Average of ratings received; null until a trade completes. */
  reputation: number | null;
  completedTrades: number;
}

/** A specific physical item a user owns. */
export interface OwnedItem {
  id: string;
  ownerId: string;
  catalogId: string;
  /** Capacity in category units (e.g. 100 ml bottle). */
  size: number;
  /** Owner-estimated remaining fraction, 0..1. Verified at inspection. */
  fill: number;
  /**
   * 1 = dislike, 5 = love. Drives the taste profile. Optional because it is
   * not in the v1 DB schema yet; treated as 3 (neutral) when missing.
   */
  rating?: 1 | 2 | 3 | 4 | 5;
  availability: Availability;
  /** What the owner thinks it's worth, if they said. */
  ownerPrice?: number;
}

// ---------------------------------------------------------------------------
// Plugin contract
// ---------------------------------------------------------------------------

export interface ValuationParams {
  /** Unit label for display, e.g. "ml". */
  unit: string;
  /** Used-market discount applied to retail when there are no comps. */
  noCompDiscount: number;
  /** +/- uncertainty of a user's fill estimate, as a fraction of capacity. */
  fillUncertainty: number;
  /** Minimum relative margin of error on any estimate. */
  minMargin: number;
  /** How much the owner's own price can pull the estimate (0..1). */
  ownerPriceWeight: number;
  /**
   * Larger items are cheaper per unit. Per-unit price is scaled by
   * (size / retailSize) ^ sizeElasticity. Use 0 to disable.
   */
  sizeElasticity: number;
}

export interface CommissionParams {
  /** Below this item value a flat fee applies. */
  flatFeeThreshold: number;
  flatFee: number;
  /** Fraction of value charged above the threshold. */
  percent: number;
}

/** Presentation hints so generic visualizations know what to draw. */
export interface VizHints {
  /** Weighted-set feature drawn on the radar. */
  radarFeature: string;
  /** Distribution features drawn as rings of the wheel (inner to outer). */
  wheelFeatures: string[];
  /** Tag feature used for the shared/new breakdown. */
  tagFeature?: string;
  /** Human noun for an item, e.g. "bottle". */
  itemNoun: string;
  itemNounPlural: string;
}

export interface CategoryPlugin {
  id: string;
  displayName: string;
  features: readonly FeatureSpec[];
  valuation: ValuationParams;
  commission: CommissionParams;
  viz: VizHints;
  /**
   * Optional: 0..1, how strongly Discovery mode should favor an entry for
   * reasons outside its features, e.g. niche and indie houses.
   */
  explorationBoost?: (entry: CatalogEntry) => number;
  /** Optional: phrase a coverage gap in category language. */
  describeGap?: (featureKey: string, category: string) => string;
}
