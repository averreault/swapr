import type { CatalogEntry, OwnedItem, PriceComp, User } from "@qzips/core";
import { deriveFlavors } from "./flavors";
import { marketPrice, wineAge } from "./market";
import { STYLES } from "./plugin";
import type { CellarRow, UserRow, WineRow, WineryRow, WineryTier } from "./rows";

export const splitNotes = (v: string | string[]) =>
  (Array.isArray(v) ? v : v.split(","))
    .map((n) => n.trim().toLowerCase())
    .filter(Boolean);

export interface AdapterWarnings {
  unknownNotes: Map<string, string[]>;
}

/** wines + wineries rows -> core CatalogEntry. One entry per wine AND vintage. */
export function toCatalogEntry(w: WineRow, winery: WineryRow | undefined, warnings?: AdapterWarnings): CatalogEntry {
  const notes = {
    primary: splitNotes(w.primary_notes),
    secondary: splitNotes(w.secondary_notes),
    tertiary: splitNotes(w.tertiary_notes),
  };
  const { flavors, unknown } = deriveFlavors(notes);
  if (unknown.length && warnings) warnings.unknownNotes.set(w.wine_id, unknown);
  const tier: WineryTier = winery?.winery_tier ?? "classic";
  return {
    id: w.wine_id,
    categoryId: "wine",
    name: `${w.wine_name} ${w.vintage}`,
    brand: winery?.winery_name ?? w.winery_id,
    year: w.vintage,
    features: {
      flavors,
      notes,
      pairings: {
        seafood: w.pair_seafood,
        poultry: w.pair_poultry,
        redmeat: w.pair_redmeat,
        cheese: w.pair_cheese,
        spicy: w.pair_spicy,
        dessert: w.pair_dessert,
      },
      style: Object.fromEntries(STYLES.map((s) => [s, s === w.wine_type ? 1 : 0])),
      body: w.body,
      tannin: w.tannin,
      acidity: w.acidity,
      sweetness: w.sweetness,
    },
    // Release price for one bottle; resale comps say what it's worth now.
    retailPrice: w.release_price,
    retailSize: 1,
    dataPoints: w.rating_count,
    // 3.4/5 -> 0, 4.6/5 -> 1: community wine ratings cluster in 3.6..4.6
    communityRating: w.rating == null ? undefined : Math.max(0, Math.min(1, (w.rating - 3.4) / 1.2)),
    sourceTrust: winery?.trust_score != null ? winery.trust_score / 100 : undefined,
    meta: {
      type: w.wine_type,
      grapes: w.grapes,
      appellation: w.appellation,
      region: w.region,
      country: w.country,
      vintage: w.vintage,
      age: wineAge(w.vintage),
      abv: w.abv,
      drinkFrom: w.drink_from,
      drinkTo: w.drink_to,
      market: marketPrice(w, tier),
      critic: w.critic_score ?? "",
      tier,
      rating: w.rating ?? "",
      ratingCount: w.rating_count,
      label: w.wine_name,
    },
    description: w.description ?? undefined,
  };
}

const STATUS = { want: "want-to-trade", open: "open-to-trade", not_available: "keep" } as const;

/**
 * Fallback while a lot has no user_rating yet: keeping it suggests you like
 * it; wanting to trade it away suggests you're less attached. Ratings set in
 * the app replace this.
 */
export const INFERRED_RATING = { not_available: 4, open: 3, want: 2 } as const;

/** Cellar row -> core item: size = number of bottles, fill = condition. */
export function toOwnedItem(c: CellarRow): OwnedItem {
  const r = c.user_rating ?? INFERRED_RATING[c.trade_status];
  return {
    id: c.cellar_id,
    ownerId: c.user_id,
    catalogId: c.wine_id,
    size: c.quantity,
    fill: c.condition / 100,
    rating: r && r >= 1 && r <= 5 ? (Math.round(r) as OwnedItem["rating"]) : undefined,
    availability: STATUS[c.trade_status],
    ownerPrice: c.user_valuation ?? undefined,
  };
}

const STATUS_ROW = { "want-to-trade": "want", "open-to-trade": "open", keep: "not_available" } as const;

/** core OwnedItem -> cellar row (for saving edits made in the app). */
export function toCellarRow(item: OwnedItem): CellarRow {
  return {
    cellar_id: item.id,
    user_id: item.ownerId,
    wine_id: item.catalogId,
    quantity: Math.max(1, Math.round(item.size)),
    condition: Math.round(item.fill * 100),
    user_valuation: item.ownerPrice ?? null,
    trade_status: STATUS_ROW[item.availability],
    user_rating: item.rating ?? null,
  };
}

export function toUser(u: UserRow): User {
  return { id: u.user_id, displayName: u.user_name, reputation: null, completedTrades: 0 };
}

/** Deterministic PRNG so demo comps are stable across reloads. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 11);

/**
 * SYNTHETIC auction / retail comps for the demo (there's no price feed yet),
 * scattered around today's market price (see market.ts). Every wine gets at
 * least 3, since even small producers trade on auction sites; popular wines
 * get up to 9. Comp prices are per bottle.
 */
export function syntheticComps(entries: readonly CatalogEntry[]): PriceComp[] {
  const out: PriceComp[] = [];
  for (const e of entries) {
    const rand = mulberry32(hash(e.id));
    const n = Math.max(3, Math.min(9, Math.round(Math.log10(Math.max(10, e.dataPoints)) * 2 - 2)));
    const market = Number(e.meta?.market) || e.retailPrice;
    for (let i = 0; i < n; i++) {
      out.push({
        catalogId: e.id,
        pricePerUnit: Math.round(market * (0.85 + rand() * 0.3) * 100) / 100,
        fill: 0.9 + rand() * 0.1,
        observedAt: new Date(Date.UTC(2026, 10, 1) - Math.floor(rand() * 180) * 864e5).toISOString(),
        source: "synthetic",
      });
    }
  }
  return out;
}
