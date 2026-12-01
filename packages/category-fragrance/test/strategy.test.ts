/**
 * Checks the strategy's Trade Compatibility Score, Preference / Discovery
 * inputs, the success funnel and the negotiation flow.
 */
import { describe, expect, it } from "vitest";
import {
  COMPATIBILITY_WEIGHTS,
  compatibilityScore,
  findTrades,
  newTrade,
  RECOMMENDATION_MODES,
  scoreCandidate,
  successFunnel,
  transition,
  type OwnedItem,
} from "@qzips/core";
import { fragrancePlugin, loadSeed, toCollectionRow, toOwnedItem } from "../src";

const seed = loadSeed();
const byName = (name: string) => seed.entries.find((x) => x.name === name)!;
const shelfOf = (rows: [string, OwnedItem["rating"]][]) =>
  rows.map(([name, rating], i) => ({
    entry: byName(name),
    item: { id: `s${i}`, ownerId: "s", catalogId: byName(name).id, size: 100, fill: 0.8, rating, availability: "open-to-trade" as const },
  }));

describe("Trade Compatibility Score", () => {
  it("uses the MVP formula in Balanced mode: 40% preference, 35% value, 25% discovery", () => {
    expect(COMPATIBILITY_WEIGHTS.balanced).toEqual({ preference: 0.4, value: 0.35, discovery: 0.25 });
    const c = compatibilityScore({ preference: 1, discovery: 0 }, 0, "balanced");
    expect(c.score).toBeCloseTo(0.4);
    expect(compatibilityScore({ preference: 0, discovery: 0 }, 1, "balanced").score).toBeCloseTo(0.35);
    expect(compatibilityScore({ preference: 0, discovery: 1 }, 0, "balanced").score).toBeCloseTo(0.25);
  });

  it("weights sum to 1 in every mode; Familiar leans on preference, Discovery on discovery", () => {
    for (const m of RECOMMENDATION_MODES) {
      const w = COMPATIBILITY_WEIGHTS[m];
      expect(w.preference + w.value + w.discovery).toBeCloseTo(1);
    }
    expect(COMPATIBILITY_WEIGHTS.familiar.preference).toBeGreaterThan(COMPATIBILITY_WEIGHTS.balanced.preference);
    expect(COMPATIBILITY_WEIGHTS.discovery.discovery).toBeGreaterThan(COMPATIBILITY_WEIGHTS.balanced.discovery);
  });

  it("every proposal carries both sides' breakdown, and its value part is the fairness", () => {
    const trades = findTrades({ plugin: fragrancePlugin, catalog: seed.catalog, comps: seed.comps, itemsByUser: seed.itemsByUser, viewerId: "1", mode: "balanced" });
    expect(trades.length).toBeGreaterThan(3);
    for (const t of trades) {
      for (const side of [t.me, t.them]) {
        const c = side.compatibility;
        expect(c.value).toBe(t.fairness);
        expect(c.score).toBeCloseTo(0.4 * c.preference + 0.35 * c.value + 0.25 * c.discovery);
      }
      expect(t.mode).toBe("balanced");
    }
  });

  it("ranks two-sided: the feed is ordered by the harmonic mean of both sides", () => {
    const trades = findTrades({ plugin: fragrancePlugin, catalog: seed.catalog, comps: seed.comps, itemsByUser: seed.itemsByUser, viewerId: "2", mode: "familiar", limit: 500 });
    const h = (a: number, b: number) => (2 * a * b) / (a + b);
    for (const t of trades) expect(t.mutualScore).toBeLessThanOrEqual(h(t.me.compatibility.score, t.them.compatibility.score) + 1e-9);
  });
});

describe("modes give different feeds", () => {
  const feed = (viewerId: string, mode: "familiar" | "discovery", offer?: string[]) =>
    findTrades({ plugin: fragrancePlugin, catalog: seed.catalog, comps: seed.comps, itemsByUser: seed.itemsByUser, viewerId, mode, offerItemIds: offer, limit: 5 });

  it("Familiar and Discovery rarely share their top pick", { timeout: 60_000 }, () => {
    let same = 0, n = 0;
    for (const u of seed.users) {
      const f = feed(u.id, "familiar"), d = feed(u.id, "discovery");
      if (!f.length) continue;
      n++;
      if (f[0]!.key === d[0]!.key) same++;
    }
    expect(same / n).toBeLessThan(0.15);
  });

  it("Familiar's picks are closer to your taste than Discovery's", () => {
    for (const u of seed.users.slice(0, 10)) {
      const mean = (ps: ReturnType<typeof feed>) => ps.reduce((a, p) => a + p.me.receivesScores.similarity.overall, 0) / ps.length;
      expect(mean(feed(u.id, "familiar"))).toBeGreaterThan(mean(feed(u.id, "discovery")));
    }
  });

  it("never shows the same fragrance twice in one feed, even from two owners", () => {
    for (const u of seed.users) {
      const ids = feed(u.id, "familiar").map((p) => p.them.gives.entry.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("scores the other collector's side the same in every mode", () => {
    const f = feed("1", "familiar", ["2"]).concat(feed("1", "discovery", ["2"]));
    const byKey = new Map<string, number>();
    for (const p of f) {
      if (byKey.has(p.key)) expect(p.them.compatibility.score).toBeCloseTo(byKey.get(p.key)!);
      byKey.set(p.key, p.them.compatibility.score);
    }
  });
});

describe("Preference and Discovery inputs", () => {
  it("brand preference: a bottle from a brand you rate 5 scores higher than one you rate 1", () => {
    const loved = shelfOf([["Sauvage", 5], ["Aventus", 3]]);
    const hated = shelfOf([["Sauvage", 1], ["Aventus", 3]]);
    const candidate = byName("Dior Homme Intense");
    expect(scoreCandidate(fragrancePlugin, loved, candidate).brandAffinity).toBeGreaterThan(
      scoreCandidate(fragrancePlugin, hated, candidate).brandAffinity,
    );
    expect(scoreCandidate(fragrancePlugin, loved, candidate).preference).toBeGreaterThan(
      scoreCandidate(fragrancePlugin, hated, candidate).preference,
    );
  });

  it("discovery: a new brand with new notes beats one you already own", () => {
    const shelf = shelfOf([["Sauvage", 4], ["Bleu de Chanel", 4]]);
    const sameish = scoreCandidate(fragrancePlugin, shelf, byName("Dior Homme Intense"));
    const different = scoreCandidate(fragrancePlugin, shelf, byName("Baccarat Rouge 540"));
    expect(sameish.brandOwned).toBe(true);
    expect(different.brandOwned).toBe(false);
    expect(different.tagOverlap).toBeLessThan(sameish.tagOverlap + 1e-9);
    expect(different.discovery).toBeGreaterThan(sameish.discovery);
  });
});

describe("Trade Success Probability funnel", () => {
  it("counts per proposal, ignores the simulated counterpart, and follows trades to completion", () => {
    const swipes = [
      { userId: "1", proposalKey: "a", decision: "yes" as const, at: "", mode: "balanced" as const },
      { userId: "2", proposalKey: "a", decision: "yes" as const, at: "", simulated: true },
      { userId: "1", proposalKey: "b", decision: "no" as const, at: "", mode: "balanced" as const },
      { userId: "3", proposalKey: "c", decision: "yes" as const, at: "", mode: "discovery" as const },
      { userId: "4", proposalKey: "d", decision: "yes" as const, at: "", simulated: true },
    ];
    const trades = [
      { proposalKey: "a", state: "completed", history: [{ state: "agreed" }, { state: "completed" }] },
      { proposalKey: "d", state: "matched", history: [] },
    ];
    const f = successFunnel(swipes, trades);
    expect(f).toEqual({ decided: 3, liked: 2, matched: 1, agreed: 1, completed: 1, successRate: 1 / 3 });
  });
});

describe("negotiation", () => {
  it("lets either side counter with their own cash amount until the other accepts", () => {
    let t = newTrade("t", { userId: "1", itemId: "x" }, { userId: "2", itemId: "y" });
    t = transition(t, { type: "OFFER", by: "1", cash: 10 });
    t = transition(t, { type: "OFFER", by: "2", cash: 25 }); // counter: B asks for more
    expect(() => transition(t, { type: "ACCEPT", by: "2" })).toThrow(); // can't accept your own offer
    t = transition(t, { type: "ACCEPT", by: "1" });
    expect(t.state).toBe("agreed");
    expect(t.offer).toEqual({ by: "2", cash: 25 });
  });

  it("declining ends in no-deal", () => {
    let t = newTrade("t", { userId: "1", itemId: "x" }, { userId: "2", itemId: "y" });
    t = transition(t, { type: "OFFER", by: "1", cash: 0 });
    t = transition(t, { type: "DECLINE", by: "2" });
    expect(t.state).toBe("no-deal");
  });
});

describe("collection rows", () => {
  it("round-trips a bottle edited in the app back to a DB row", () => {
    for (const row of seed.rows.collection.slice(0, 20)) {
      const item = toOwnedItem({ ...row, user_rating: 5 });
      expect(toCollectionRow(item)).toEqual({ ...row, user_rating: 5 });
    }
  });
});
