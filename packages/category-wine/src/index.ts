import type { CatalogEntry, OwnedItem, User } from "@qzips/core";
import { syntheticComps, toCatalogEntry, toOwnedItem, toUser, type AdapterWarnings } from "./adapter";
import * as seed from "./seed";

export * from "./flavors";
export * from "./plugin";
export * from "./rows";
export * from "./market";
export * from "./adapter";

/** Load the demo seed through the same adapters a DB-backed repo would use. */
export function loadSeed() {
  const wineryById = new Map(seed.wineries.map((w) => [w.winery_id, w]));
  const warnings: AdapterWarnings = { unknownNotes: new Map() };
  const entries: CatalogEntry[] = seed.wines.map((w) => toCatalogEntry(w, wineryById.get(w.winery_id), warnings));
  const catalog = new Map(entries.map((e) => [e.id, e]));
  const users: User[] = seed.users.map(toUser);
  const itemsByUser = new Map<string, OwnedItem[]>();
  for (const row of seed.cellar) {
    const item = toOwnedItem(row);
    itemsByUser.set(item.ownerId, [...(itemsByUser.get(item.ownerId) ?? []), item]);
  }
  return { entries, catalog, users, itemsByUser, comps: syntheticComps(entries), warnings, rows: { ...seed, collection: seed.cellar } };
}
