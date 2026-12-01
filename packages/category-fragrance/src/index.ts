import type { CatalogEntry, OwnedItem, User } from "@qzips/core";
import { toCatalogEntry, toOwnedItem, toUser, syntheticComps, type AdapterWarnings } from "./adapter";
import * as seed from "./seed";

export * from "./accords";
export * from "./plugin";
export * from "./rows";
export * from "./adapter";
export { personaTagline } from "./seed";

/** Load the demo seed through the same adapters a DB-backed repo would use. */
export function loadSeed() {
  const brandById = new Map(seed.brands.map((b) => [b.brand_id, b]));
  const warnings: AdapterWarnings = { unknownNotes: new Map() };
  const entries: CatalogEntry[] = seed.fragrances.map((f) => toCatalogEntry(f, brandById.get(f.brand_id), warnings));
  const catalog = new Map(entries.map((e) => [e.id, e]));
  const users: User[] = seed.users.map(toUser);
  const itemsByUser = new Map<string, OwnedItem[]>();
  for (const row of seed.collection) {
    const item = toOwnedItem(row);
    itemsByUser.set(item.ownerId, [...(itemsByUser.get(item.ownerId) ?? []), item]);
  }
  return { entries, catalog, users, itemsByUser, comps: syntheticComps(entries), warnings, rows: seed };
}
