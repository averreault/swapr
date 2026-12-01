import type { CatalogEntry, OwnedItem, PriceComp, User } from "@qzips/core";
import { deriveAccords } from "./accords";
import { CONCENTRATION_LEVEL } from "./plugin";
import { RETAIL_SIZE_ML, type BrandRow, type CollectionRow, type FragranceRow, type UserRow } from "./rows";

export const splitNotes = (v: string | string[]) =>
  (Array.isArray(v) ? v : v.split(","))
    .map((n) => n.trim().toLowerCase())
    .filter(Boolean);

const GENDER = {
  men: { masculine: 1, feminine: 0 },
  women: { masculine: 0, feminine: 1 },
  unisex: { masculine: 0.5, feminine: 0.5 },
} as const;

export interface AdapterWarnings {
  unknownNotes: Map<string, string[]>;
}

/** fragrances + brands rows -> core CatalogEntry. */
export function toCatalogEntry(f: FragranceRow, brand: BrandRow | undefined, warnings?: AdapterWarnings): CatalogEntry {
  const notes = { top: splitNotes(f.top_notes), middle: splitNotes(f.middle_notes), base: splitNotes(f.base_notes) };
  const { accords, unknown } = deriveAccords(notes);
  if (unknown.length && warnings) warnings.unknownNotes.set(f.fragrance_id, unknown);
  return {
    id: f.fragrance_id,
    categoryId: "fragrance",
    name: f.fragrance_name,
    brand: brand?.brand_name ?? f.brand_id,
    features: {
      accords,
      notes,
      seasons: {
        spring: f.season_spring ?? 0,
        summer: f.season_summer ?? 0,
        fall: f.season_fall ?? 0,
        winter: f.season_winter ?? 0,
      },
      gender: GENDER[f.gender_target],
      intensity: CONCENTRATION_LEVEL[f.concentration],
    },
    retailPrice: f.retail_value ?? 0,
    retailSize: f.retail_size_ml ?? RETAIL_SIZE_ML,
    dataPoints: f.rating_count,
    // 3.0/5 -> 0, 4.5/5 -> 1: real ratings cluster in 3.5..4.5
    communityRating: f.rating == null ? undefined : Math.max(0, Math.min(1, (f.rating - 3) / 1.5)),
    sourceTrust: brand?.trust_score != null ? brand.trust_score / 100 : undefined,
    meta: {
      concentration: f.concentration,
      gender: f.gender_target,
      tier: brand?.brand_tier ?? "unknown",
      country: brand?.country_origin ?? "",
      rating: f.rating ?? "",
      ratingCount: f.rating_count,
      domain: brand?.brand_domain ?? "",
    },
    description: f.description ?? undefined,
  };
}

const STATUS = { want: "want-to-trade", open: "open-to-trade", not_available: "keep" } as const;

/**
 * Fallback while a bottle has no user_rating yet (the column exists but the
 * team data hasn't filled it in): keeping a bottle suggests you like it;
 * wanting to trade it away suggests you're bored of it (the plan's own
 * definition of "want"). Ratings set in the app replace this.
 */
export const INFERRED_RATING = { not_available: 4, open: 3, want: 2 } as const;

export function toOwnedItem(c: CollectionRow): OwnedItem {
  const r = c.user_rating ?? INFERRED_RATING[c.trade_status];
  return {
    id: c.bottle_id,
    ownerId: c.user_id,
    catalogId: c.fragrance_id,
    size: c.bottle_size,
    fill: c.fill_level / 100,
    rating: r && r >= 1 && r <= 5 ? (Math.round(r) as OwnedItem["rating"]) : undefined,
    availability: STATUS[c.trade_status],
    ownerPrice: c.user_valuation ?? undefined,
  };
}

const STATUS_ROW = { "want-to-trade": "want", "open-to-trade": "open", keep: "not_available" } as const;

/** core OwnedItem -> collection row (for saving edits made in the app). */
export function toCollectionRow(item: OwnedItem): CollectionRow {
  return {
    bottle_id: item.id,
    user_id: item.ownerId,
    fragrance_id: item.catalogId,
    bottle_size: Math.round(item.size),
    fill_level: Math.round(item.fill * 100),
    user_valuation: item.ownerPrice ?? null,
    trade_status: STATUS_ROW[item.availability],
    user_rating: item.rating ?? null,
  };
}

export function toUser(u: UserRow): User {
  return { id: u.user_id, displayName: u.user_name, reputation: null, completedTrades: 0 };
}

/** Deterministic PRNG so demo comps are stable across reloads. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/**
 * SYNTHETIC resale comps for the demo (there's no price-history table yet).
 * Popular bottles get more comps; niche holds value better than clones.
 */
export function syntheticComps(entries: readonly CatalogEntry[]): PriceComp[] {
  const out: PriceComp[] = [];
  for (const e of entries) {
    const rand = mulberry32(hash(e.id));
    const n = Math.max(0, Math.min(9, Math.round(Math.log10(e.dataPoints) * 3 - 8)));
    const tier = e.meta?.tier;
    const retention = tier === "niche" ? 0.72 : tier === "clone" ? 0.6 : 0.65;
    const perMl = e.retailPrice / e.retailSize;
    for (let i = 0; i < n; i++) {
      out.push({
        catalogId: e.id,
        pricePerUnit: Math.round(perMl * retention * (0.8 + rand() * 0.4) * 100) / 100,
        fill: 0.5 + rand() * 0.5,
        observedAt: new Date(Date.UTC(2026, 10, 1) - Math.floor(rand() * 180) * 864e5).toISOString(),
        source: "synthetic",
      });
    }
  }
  return out;
}
