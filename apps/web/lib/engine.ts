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
import { labelFor, loadData, plugin, wheel, type InventoryRow } from "./category";

const data = loadData();

export const catalog = data.catalog;
export const entries = data.entries;
export const users = data.users;
export const comps = data.comps;
export const projection = projectCatalog(plugin, entries);
export const pointById = new Map(projection.points.map((p) => [p.id, p]));
const userById = new Map(users.map((u) => [u.id, u]));
const wheelCopy = wheel;

/** Seed rows from data/collection.csv, in the DB row shape. */
export const seedRows: readonly InventoryRow[] = data.rows.collection;

/** Seed inventory from data/collection.csv. */
export const seedInventory: ReadonlyMap<string, readonly OwnedItem[]> = data.itemsByUser;
let inventory: ReadonlyMap<string, readonly OwnedItem[]> = seedInventory;

/** Items promised in an agreed trade: nobody can trade them elsewhere. */
let reserved: ReadonlySet<string> = new Set();
let tradeable: ReadonlyMap<string, readonly OwnedItem[]> | null = null;

/** Called by the store whenever the inventory changes. */
export function setInventory(next: ReadonlyMap<string, readonly OwnedItem[]>) {
  if (next !== inventory) tradeable = null;
  inventory = next;
}

/** Called by the store whenever the set of committed items changes. */
export function setReserved(next: ReadonlySet<string>) {
  const same = next.size === reserved.size && [...next].every((id) => reserved.has(id));
  if (same) return;
  reserved = next;
  tradeable = null;
}

/** The inventory minus reserved items: what matching may pair up. */
function tradeableInventory(): ReadonlyMap<string, readonly OwnedItem[]> {
  if (tradeable) return tradeable;
  if (!reserved.size) return (tradeable = inventory);
  const m = new Map<string, readonly OwnedItem[]>();
  for (const [u, items] of inventory) m.set(u, items.filter((i) => !reserved.has(i.id)));
  return (tradeable = m);
}

export const isReserved = (itemId: string) => reserved.has(itemId);

export const userName = (id: string) => userById.get(id)?.displayName ?? id;

/** One-line taste summary, e.g. "Woody · Amber, mostly fall" or "Black fruit · Oak, best with red meat". */
export function tasteSummary(userId: string): string {
  const p = profileOf(userId);
  const summaryPrefix = wheelCopy.summaryPrefix;
  const accords = p.weightedSets[plugin.viz.radarFeature] ?? {};
  const top = Object.entries(accords).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => labelFor(plugin.viz.radarFeature, k));
  const wheel = plugin.viz.wheelFeatures[0];
  const dist = wheel ? p.distributions[wheel] ?? {} : {};
  const [season] = Object.entries(dist).sort((a, b) => b[1] - a[1])[0] ?? [];
  return `${top.join(" · ")}${season && wheel ? `, ${summaryPrefix} ${labelFor(wheel, season).toLowerCase()}` : ""}`;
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
    itemsByUser: tradeableInventory(),
    viewerId: userId,
    offerItemIds: opts.offerIds,
    mode: opts.mode,
    limit: 25,
  });
}

/** Similarity to your taste that earns a "We think you might love" spot. */
export const STANDOUT_SIMILARITY = 0.8;

/**
 * Hinge-style standouts: tradeable bottles at least 80% similar to the
 * viewer's overall taste, best first. Searches a wider pool than the feed so
 * a great match isn't missed just because it ranked outside the top 25.
 */
export function standoutsFor(userId: string, mode: RecommendationMode, limit = 3) {
  return findTrades({ plugin, catalog, comps, itemsByUser: tradeableInventory(), viewerId: userId, mode, limit: 300 })
    .filter((p) => p.me.receivesScores.similarity.overall >= STANDOUT_SIMILARITY)
    .sort((a, b) => b.me.receivesScores.similarity.overall - a.me.receivesScores.similarity.overall)
    .slice(0, limit);
}

/**
 * The proposal for one specific pairing (my bottle for their bottle), e.g.
 * when someone liked a bottle and the trade's offered bottle changes.
 */
export function proposalFor(viewerId: string, myItemId: string, theirItemId: string, mode: RecommendationMode) {
  return (
    findTrades({ plugin, catalog, comps, itemsByUser: tradeableInventory(), viewerId, offerItemIds: [myItemId], mode, limit: 1000, diversify: false }).find(
      (p) => p.them.gives.item.id === theirItemId,
    ) ?? null
  );
}

/** Best trade proposal involving one of their bottles, for "like this bottle" from My shelf. */
export function bestProposalForTheirItem(viewerId: string, theirItemId: string, mode: RecommendationMode) {
  return (
    findTrades({ plugin, catalog, comps, itemsByUser: tradeableInventory(), viewerId, mode, limit: 1000, diversify: false }).find(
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
    for (const item of items) if (item.catalogId === catalogId && item.availability !== "keep" && !reserved.has(item.id)) out.push({ userId, item });
  }
  return out;
}
