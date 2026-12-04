import type { CatalogEntry, OwnedItem, PurchaseLink, User } from "@qzips/core";
import { toCatalogEntry, toOwnedItem, toUser, syntheticComps, type AdapterWarnings } from "./adapter";
import * as seed from "./seed";

export * from "./accords";
export * from "./plugin";
export * from "./rows";
export * from "./adapter";

/** Load the demo seed through the same adapters a DB-backed repo would use. */
export function loadSeed() {
  const brandById = new Map(seed.brands.map((b) => [b.brand_id, b]));
  const warnings: AdapterWarnings = { unknownNotes: new Map() };
  // Discounters first, then the brand's own store.
  const buyBy = new Map<string, PurchaseLink[]>();
  for (const l of seed.buyLinks) {
    buyBy.set(l.fragrance_id, [...(buyBy.get(l.fragrance_id) ?? []), { retailer: l.retailer, kind: l.kind, url: l.url }]);
  }
  // Jomashop, then FragranceNet, then any other discounter, then the brand.
  const rank = (l: PurchaseLink) => (l.kind === "brand" ? 3 : l.retailer === "Jomashop" ? 0 : l.retailer === "FragranceNet" ? 1 : 2);
  for (const links of buyBy.values()) links.sort((a, b) => rank(a) - rank(b));
  const entries: CatalogEntry[] = seed.fragrances.map((f) => ({
    ...toCatalogEntry(f, brandById.get(f.brand_id), warnings),
    buyNew: buyBy.get(f.fragrance_id) ?? [],
  }));
  const catalog = new Map(entries.map((e) => [e.id, e]));
  const users: User[] = seed.users.map(toUser);
  const itemsByUser = new Map<string, OwnedItem[]>();
  for (const row of seed.collection) {
    const item = toOwnedItem(row);
    itemsByUser.set(item.ownerId, [...(itemsByUser.get(item.ownerId) ?? []), item]);
  }
  return { entries, catalog, users, itemsByUser, comps: syntheticComps(entries), warnings, rows: seed };
}
