/**
 * Which Supabase tables and columns each category saves to. Plain data (no
 * category code), so the API routes can use it on the server.
 *
 * The browser says which category it's in with the `x-swapr-category` header.
 */
import { DEFAULT_CATEGORY, isCategoryId, type CategoryId } from "./categories";

export interface DbSchema {
  /** Inventory table and its columns. */
  inventory: string;
  id: string;
  item: string;
  size: string;
  fill: string;
  sizeMax: number;
  /** Whole-number sizes only (bottles in a lot). */
  integerSize: boolean;
  /** Highest asking price a seller can set, in dollars. */
  priceMax: number;
  swipes: string;
  trades: string;
}

export const DB_SCHEMA: Record<CategoryId, DbSchema> = {
  fragrance: {
    inventory: "collection", id: "bottle_id", item: "fragrance_id", size: "bottle_size", fill: "fill_level",
    sizeMax: 1000, integerSize: false, priceMax: 5_000, swipes: "swipes", trades: "trades",
  },
  wine: {
    inventory: "cellar", id: "cellar_id", item: "wine_id", size: "quantity", fill: "condition",
    sizeMax: 120, integerSize: true, priceMax: 50_000, swipes: "wine_swipes", trades: "wine_trades",
  },
};

export const CATEGORY_HEADER = "x-swapr-category";

/** The schema for a request (fragrance when the header is missing, for old clients). */
export function schemaFor(req: Request): DbSchema | null {
  const id = req.headers.get(CATEGORY_HEADER) ?? DEFAULT_CATEGORY;
  return isCategoryId(id) ? DB_SCHEMA[id] : null;
}
