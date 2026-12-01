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
  /** 0..100 */
  trust_score: number;
}

export interface FragranceRow {
  fragrance_id: string;
  fragrance_name: string;
  brand_id: string;
  concentration: Concentration;
  gender_target: GenderTarget;
  /** Retail price (USD) for the reference size. See RETAIL_SIZE_ML. */
  retail_value: number;
  /** 0..100 community vote % per season. */
  season_winter: number;
  season_spring: number;
  season_summer: number;
  season_fall: number;
  /** Comma-separated in the DB; arrays are accepted too. */
  top_notes: string | string[];
  middle_notes: string | string[];
  base_notes: string | string[];
  /** Community rating, 0..5. */
  rating: number;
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
   * PROPOSED column (not in v1 schema): how much the owner likes the bottle,
   * 1..5. The taste profile needs it; null is treated as neutral (3).
   */
  user_rating?: number | null;
}

/**
 * The v1 schema has a single retail_value with no size. We assume it is the
 * price of a 100 ml bottle. Recommend adding `retail_size_ml` to fragrances.
 */
export const RETAIL_SIZE_ML = 100;
