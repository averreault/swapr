/**
 * Wires the core engine to the catalog and the current inventory. The catalog
 * is static (generated from data/*.csv); the inventory starts from the seed
 * collection and is replaced by the store once saved data loads (Supabase or
 * this browser), and again after every edit on My shelf.
 */
import {
  buildProfile,
  findTrades,
  projectCatalog,
  scoreCandidate,
  similarity,
  valueItem,
  type CatalogEntry,
  type OwnedItem,
  type RecommendationMode,
  type ResolvedItem,
} from "@qzips/core";
import { labelFor, loadData, plugin, type InventoryRow } from "./category";

const data = loadData();

export const catalog = data.catalog;
export const entries = data.entries;
export const users = data.users;
export const comps = data.comps;
export const projection = projectCatalog(plugin, entries);
export const pointById = new Map(projection.points.map((p) => [p.id, p]));
const userById = new Map(users.map((u) => [u.id, u]));

/** Seed rows from data/collection.csv, in the DB row shape. */
export const seedRows: readonly InventoryRow[] = data.rows.collection;

/** Seed inventory from data/collection.csv. */
export const seedInventory: ReadonlyMap<string, readonly OwnedItem[]> = data.itemsByUser;
let inventory: ReadonlyMap<string, readonly OwnedItem[]> = seedInventory;

/** Called by the store whenever the inventory changes. */
export function setInventory(next: ReadonlyMap<string, readonly OwnedItem[]>) {
  inventory = next;
}

export const userName = (id: string) => userById.get(id)?.displayName ?? id;

/** One-line taste summary, e.g. "Woody · Amber, mostly fall". */
export function tasteSummary(userId: string): string {
  const p = profileOf(userId);
  const accords = p.weightedSets[plugin.viz.radarFeature] ?? {};
  const top = Object.entries(accords).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => labelFor(plugin.viz.radarFeature, k));
  const wheel = plugin.viz.wheelFeatures[0];
  const dist = wheel ? p.distributions[wheel] ?? {} : {};
  const [season] = Object.entries(dist).sort((a, b) => b[1] - a[1])[0] ?? [];
  return `${top.join(" · ")}${season && wheel ? `, mostly ${labelFor(wheel, season).toLowerCase()}` : ""}`;
}

export function itemsOf(userId: string): readonly OwnedItem[] {
  return inventory.get(userId) ?? [];
}

export function resolvedItemsOf(userId: string): ResolvedItem[] {
  return itemsOf(userId).flatMap((item) => {
    const entry = catalog.get(item.catalogId);
    return entry ? [{ item, entry }] : [];
  });
}

export function profileOf(userId: string) {
  return buildProfile(plugin, resolvedItemsOf(userId));
}

export function valuationOf(item: OwnedItem) {
  const entry = catalog.get(item.catalogId)!;
  return valueItem(item, entry, comps, plugin.valuation);
}

export function feedFor(userId: string, opts: { mode: RecommendationMode; offerIds: string[] }) {
  return findTrades({
    plugin,
    catalog,
    comps,
    itemsByUser: inventory,
    viewerId: userId,
    offerItemIds: opts.offerIds,
    mode: opts.mode,
    limit: 25,
  });
}

/**
 * Simulated counterpart: someone "likes" a trade when its Trade Compatibility
 * Score for them is at least this high (about the top 30% of proposals in
 * every mode). In production their swipe arrives from their own feed.
 */
export const COUNTERPART_YES_THRESHOLD = 0.6;

/**
 * Hinge-style "Liked you": collectors who'd swipe yes on trading their
 * bottle for one of yours, best for them first. One card per bottle they offer.
 */
export function incomingLikesFor(userId: string, opts: { mode: RecommendationMode }) {
  return findTrades({ plugin, catalog, comps, itemsByUser: inventory, viewerId: userId, mode: opts.mode, limit: 500 })
    .filter((p) => p.them.compatibility.score >= COUNTERPART_YES_THRESHOLD)
    .sort((a, b) => b.them.compatibility.score - a.them.compatibility.score)
    // At most 2 cards per collector, so the list shows people, not one heavy lister.
    .filter(((seen) => (p: { them: { userId: string } }) => {
      const n = seen.get(p.them.userId) ?? 0;
      seen.set(p.them.userId, n + 1);
      return n < 2;
    })(new Map<string, number>()))
    .slice(0, 12);
}

/**
 * The proposal for one specific pairing (my bottle for their bottle), e.g.
 * when someone liked a bottle and the trade's offered bottle changes.
 */
export function proposalFor(viewerId: string, myItemId: string, theirItemId: string, mode: RecommendationMode) {
  return (
    findTrades({ plugin, catalog, comps, itemsByUser: inventory, viewerId, offerItemIds: [myItemId], mode, limit: 1000, diversify: false }).find(
      (p) => p.them.gives.item.id === theirItemId,
    ) ?? null
  );
}

/** Best trade proposal involving one of their bottles, for "like this bottle" from My shelf. */
export function bestProposalForTheirItem(viewerId: string, theirItemId: string, mode: RecommendationMode) {
  return (
    findTrades({ plugin, catalog, comps, itemsByUser: inventory, viewerId, mode, limit: 1000, diversify: false }).find(
      (p) => p.them.gives.item.id === theirItemId,
    ) ?? null
  );
}

/** Catalog-wide recommendations (not limited to what's tradeable right now). */
export function discoverFor(userId: string, mode: RecommendationMode, limit = 6) {
  const items = resolvedItemsOf(userId);
  const owned = new Set(items.map((r) => r.entry.id));
  return entries
    .filter((e) => !owned.has(e.id))
    .map((e) => ({ entry: e, scores: scoreCandidate(plugin, items, e, { mode }) }))
    .sort((a, b) => b.scores.recommendation - a.scores.recommendation)
    .slice(0, limit);
}

export function compareEntries(a: CatalogEntry, b: CatalogEntry) {
  return similarity(plugin, a, b);
}

/** Who on the platform has this item available to trade? */
export function availableFrom(catalogId: string, exceptUser?: string) {
  const out: { userId: string; item: OwnedItem }[] = [];
  for (const [userId, items] of inventory) {
    if (userId === exceptUser) continue;
    for (const item of items) if (item.catalogId === catalogId && item.availability !== "keep") out.push({ userId, item });
  }
  return out;
}
