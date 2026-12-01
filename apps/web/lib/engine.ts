/**
 * Demo "backend": wires the core engine to the seed data in memory. In
 * production these become API calls; the shapes returned stay the same.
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
import { labelFor, loadData, plugin } from "./category";

const data = loadData();

export const catalog = data.catalog;
export const entries = data.entries;
export const users = data.users;
export const comps = data.comps;
export const projection = projectCatalog(plugin, entries);
export const pointById = new Map(projection.points.map((p) => [p.id, p]));
const userById = new Map(users.map((u) => [u.id, u]));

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

export function itemsOf(userId: string): OwnedItem[] {
  return data.itemsByUser.get(userId) ?? [];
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
    itemsByUser: data.itemsByUser,
    viewerId: userId,
    offerItemIds: opts.offerIds,
    mode: opts.mode,
    limit: 25,
  });
}

/**
 * Simulated counterpart: someone "likes" a trade when the bottle they'd
 * receive scores at least this well for them. In production their swipe
 * arrives from their own feed.
 */
export const COUNTERPART_YES_THRESHOLD = 0.4;

/**
 * Hinge-style "Liked you": collectors who'd swipe yes on trading their
 * bottle for one of yours, best for them first. One card per bottle they offer.
 */
export function incomingLikesFor(userId: string, opts: { mode: RecommendationMode }) {
  return findTrades({ plugin, catalog, comps, itemsByUser: data.itemsByUser, viewerId: userId, mode: opts.mode, limit: 500 })
    .filter((p) => p.them.receivesScores.recommendation >= COUNTERPART_YES_THRESHOLD)
    .sort((a, b) => b.them.receivesScores.recommendation - a.them.receivesScores.recommendation)
    // At most 2 cards per collector, so the list shows people, not one heavy lister.
    .filter(((seen) => (p: { them: { userId: string } }) => {
      const n = seen.get(p.them.userId) ?? 0;
      seen.set(p.them.userId, n + 1);
      return n < 2;
    })(new Map<string, number>()))
    .slice(0, 12);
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
  for (const [userId, items] of data.itemsByUser) {
    if (userId === exceptUser) continue;
    for (const item of items) if (item.catalogId === catalogId && item.availability !== "keep") out.push({ userId, item });
  }
  return out;
}
