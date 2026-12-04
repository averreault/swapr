/**
 * Row types mirroring the QZips database schema 1:1 (see db/schema.sql).
 * Adapters convert these rows into the category-agnostic core model, so the
 * core never sees column names.
 */

export type Concentration = "EDT" | "EDP" | "Parfum" | "Extrait";
export type GenderTarget = "men" | "women" | "unisex";
export type BrandTier = "designer" | "niche" | "indie" | "celebrity" | "clone";
export type TradeStatus = "want" | "open" | "not_available";

export interface BrandRow {
  brand_id: string;
  brand_name: string;
  country_origin: string;
  brand_tier: BrandTier;
  /** Used to build the logo URL in the app. */
  brand_domain?: string | null;
  /** 0..100, computed upstream from brand signals. */
  trust_score: number | null;
}

export interface FragranceRow {
  fragrance_id: string;
  fragrance_name: string;
  brand_id: string;
  concentration: Concentration;
  gender_target: GenderTarget;
  /** Approximate US MSRP for the standard full-size bottle. */
  retail_value: number | null;
  /**
   * Size of that bottle. Not a DB column yet: the generator fills it from the
   * catalog.sql note (~100 ml; MFK ~70 ml, CDG ~50 ml). PROPOSED column.
   */
  retail_size_ml?: number;
  /** 0..100 community vote % per season. */
  season_winter: number | null;
  season_spring: number | null;
  season_summer: number | null;
  season_fall: number | null;
  /** Comma-separated in the DB; arrays are accepted too. */
  top_notes: string | string[];
  middle_notes: string | string[];
  base_notes: string | string[];
  /** Community rating, 0..5. */
  rating: number | null;
  rating_count: number;
  description: string | null;
}

export interface UserRow {
  user_id: string;
  user_name: string;
  email: string;
  user_city: string;
  user_address: string;
}

export interface CollectionRow {
  bottle_id: string;
  user_id: string;
  fragrance_id: string;
  /** ml */
  bottle_size: number;
  /** percent 0..100 */
  fill_level: number;
  user_valuation: number | null;
  trade_status: TradeStatus;
  /**
   * How much the owner likes the bottle, 1..5. Drives the Preference Score.
   * Blank in the seed CSV until the team fills it in; when null, the adapter
   * infers it from trade_status (see INFERRED_RATING). Editable in the app.
   */
  user_rating?: number | null;
}

/**
 * A verified place to buy a fragrance new (data/buy_links.csv). Each URL was
 * found in a search result for that exact fragrance, never constructed.
 */
export interface BuyLinkRow {
  fragrance_id: string;
  retailer: string;
  kind: "discounter" | "brand";
  url: string;
}

/** Fallback when a row has no retail_size_ml. */
export const RETAIL_SIZE_ML = 100;
