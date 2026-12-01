/**
 * Row types mirroring the wine tables (see data/wine/catalog.sql). Adapters
 * convert these rows into the category-agnostic core model, so the core never
 * sees column names.
 */

export type WineType = "red" | "white" | "rose" | "sparkling" | "dessert" | "fortified";
/**
 * icon     = first growths and cult wines (Margaux, Sassicaia, Grange)
 * classic  = established estates and houses (Lynch-Bages, Jadot, Ridge)
 * boutique = small grower-producers (Huet, Tempier, Vajra)
 * natural  = low-intervention producers (Cornelissen, Gut Oggau)
 * value    = big-volume supermarket brands (Meiomi, La Marca)
 */
export type WineryTier = "icon" | "classic" | "boutique" | "natural" | "value";
export type TradeStatus = "want" | "open" | "not_available";

export interface WineryRow {
  winery_id: string;
  winery_name: string;
  country: string;
  region: string;
  winery_tier: WineryTier;
  founded: number | null;
  /** 0..100: consistency and provenance (how reliably bottles are what they claim). */
  trust_score: number | null;
}

export interface WineRow {
  wine_id: string;
  wine_name: string;
  winery_id: string;
  vintage: number;
  wine_type: WineType;
  /** Comma-separated, dominant grape first. */
  grapes: string;
  appellation: string;
  region: string;
  country: string;
  abv: number;
  /** Structure, 1 (low) .. 5 (high). */
  body: number;
  tannin: number;
  acidity: number;
  /** 1 = bone dry, 5 = lusciously sweet. */
  sweetness: number;
  /** Release (first sale) price per 750 ml bottle, USD. */
  release_price: number;
  /** Drinking window: from when it's ready to when it's past its best. */
  drink_from: number;
  drink_to: number;
  /** 0..100 community votes: what people pair it with. */
  pair_seafood: number;
  pair_poultry: number;
  pair_redmeat: number;
  pair_cheese: number;
  pair_spicy: number;
  pair_dessert: number;
  /** Comma-separated tasting notes (arrays are accepted too). */
  primary_notes: string | string[];
  secondary_notes: string | string[];
  tertiary_notes: string | string[];
  /** Community rating, 0..5. */
  rating: number | null;
  rating_count: number;
  /** Professional critic score, 0..100 points. */
  critic_score: number | null;
  description: string | null;
}

export interface UserRow {
  user_id: string;
  user_name: string;
  email: string;
  user_city: string;
  user_address: string;
}

/** One line in someone's cellar: N bottles of the same wine and vintage. */
export interface CellarRow {
  cellar_id: string;
  user_id: string;
  wine_id: string;
  /** Number of 750 ml bottles. */
  quantity: number;
  /**
   * Condition 0..100: fill level (ullage), cork, label and storage history.
   * 100 = pristine, stored in a professional cellar; ~85 = low shoulder fill.
   */
  condition: number;
  /** What the owner thinks the whole lot is worth. */
  user_valuation: number | null;
  trade_status: TradeStatus;
  user_rating?: number | null;
}

/** Every catalog price is per standard 750 ml bottle. */
export const BOTTLE_ML = 750;
