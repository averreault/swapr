import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildProfile,
  findTrades,
  projectCatalog,
  RECOMMENDATION_MODES,
  scoreCandidate,
  similarity,
  valueItem,
} from "@qzips/core";
import { fragrancePlugin, loadSeed } from "../src";

const seed = loadSeed();
const csvRows = (f: string) => readFileSync(join(__dirname, "../../../data", f), "utf8").trim().split(/\r?\n/).length - 1;

/** A controlled shelf, independent of whatever is in data/collection.csv. */
const shelfOf = (spec: readonly (readonly [string, 1 | 2 | 3 | 4 | 5])[]) =>
  spec.map(([name, rating], i) => ({
    entry: byName(name),
    item: { id: `s${i}`, ownerId: "s", catalogId: byName(name).id, size: 100, fill: 0.8, rating, availability: "open-to-trade" as const },
  }));
/** Cold-weather shelf: no summer scents. */
const winterShelf = () => shelfOf([["Grand Soir", 5], ["Khamrah", 5], ["Spicebomb Extreme", 4], ["Interlude Man", 4]]);
const byName = (name: string) => {
  const e = seed.entries.find((x) => x.name === name);
  if (!e) throw new Error(`no fragrance named ${name}`);
  return e;
};
const resolved = (userId: string) =>
  seed.itemsByUser.get(userId)!.map((item) => ({ item, entry: seed.catalog.get(item.catalogId)! }));

describe("fragrance catalog (data/*.csv)", () => {
  it("loads every row from the CSVs", () => {
    // Counted from the CSVs, so new data doesn't break the test.
    expect(seed.entries).toHaveLength(csvRows("fragrances.csv"));
    expect(seed.rows.brands).toHaveLength(csvRows("brands.csv"));
    expect(seed.users).toHaveLength(csvRows("users.csv"));
    expect([...seed.itemsByUser.values()].flat()).toHaveLength(csvRows("collection.csv"));
  });

  it("infers a rating from trade_status while user_rating is missing", () => {
    const all = [...seed.itemsByUser.values()].flat();
    expect(all.find((i) => i.availability === "want-to-trade")!.rating).toBe(2);
    expect(all.find((i) => i.availability === "keep")!.rating).toBe(4);
  });

  it("maps every note to an accord", () => {
    expect([...seed.warnings.unknownNotes.entries()]).toEqual([]);
  });

  it("every demo bottle points at a real fragrance", () => {
    for (const items of seed.itemsByUser.values())
      for (const i of items) expect(seed.catalog.has(i.catalogId), i.catalogId).toBe(true);
  });

  it("uses the smaller reference bottle for MFK and CDG", () => {
    expect(byName("Baccarat Rouge 540").retailSize).toBe(70);
    expect(byName("Wonderwood").retailSize).toBe(50);
    expect(byName("Sauvage").retailSize).toBe(100);
  });

  it("rates two fresh blues closer than a fresh vs. a heavy amber", () => {
    const close = similarity(fragrancePlugin, byName("Sauvage"), byName("Bleu de Chanel")).overall;
    const far = similarity(fragrancePlugin, byName("Sauvage"), byName("Grand Soir")).overall;
    expect(close).toBeGreaterThan(far + 0.2);
  });
});

describe("profiles and scoring", () => {
  it("finds the summer gap on a cold-weather shelf", () => {
    const p = buildProfile(fragrancePlugin, winterShelf());
    expect(p.gaps.seasons!.map((g) => g.category)).toContain("summer");
  });

  it("values a half-used bottle below half retail, with a range", () => {
    const e = byName("Sauvage");
    const v = valueItem({ size: 100, fill: 0.5 }, e, seed.comps, fragrancePlugin.valuation);
    expect(v.estimate).toBeLessThan(e.retailPrice / 2);
    expect(v.low).toBeLessThan(v.estimate);
    expect(v.high).toBeGreaterThan(v.estimate);
  });

  it("measures similarity against overall taste, not a single bottle", () => {
    // Controlled shelf: three loved warm ambers, one disliked aquatic.
    const shelf = (
      [["Grand Soir", 5], ["Khamrah", 5], ["Spicebomb Extreme", 4], ["Nautica Voyage", 1]] as const
    ).map(([name, rating], i) => ({
      entry: byName(name),
      item: { id: `t${i}`, ownerId: "t", catalogId: byName(name).id, size: 100, fill: 0.8, rating, availability: "open-to-trade" as const },
    }));
    const warm = scoreCandidate(fragrancePlugin, shelf, byName("Spicebomb"));
    const fresh = scoreCandidate(fragrancePlugin, shelf, byName("Nautica Blue"));
    expect(warm.similarity.overall).toBeGreaterThan(fresh.similarity.overall + 0.15);
  });

  it("scores a summer scent as gap-filling and novel for a shelf with a summer gap", () => {
    const items = winterShelf();
    const summer = scoreCandidate(fragrancePlugin, items, byName("Silver Mountain Water"));
    const winter = scoreCandidate(fragrancePlugin, items, byName("Spicebomb"));
    expect(summer.gapFill).toBeGreaterThan(winter.gapFill);
    expect(summer.novelty).toBeGreaterThan(winter.novelty);
  });

  it("modes rank differently: familiar picks close, discovery picks far", () => {
    const items = winterShelf();
    const owned = new Set(items.map((r) => r.entry.id));
    const top = (mode: (typeof RECOMMENDATION_MODES)[number]) =>
      seed.entries
        .filter((e) => !owned.has(e.id))
        .map((e) => ({ e, s: scoreCandidate(fragrancePlugin, items, e, { mode }) }))
        .sort((a, b) => b.s.recommendation - a.s.recommendation)
        .slice(0, 5);
    const mean = (xs: { s: { similarity: { overall: number }; explorationBoost: number } }[], f: (x: (typeof xs)[number]) => number) =>
      xs.reduce((a, x) => a + f(x), 0) / xs.length;
    const fam = top("familiar");
    const disc = top("discovery");
    expect(mean(fam, (x) => x.s.similarity.overall)).toBeGreaterThan(mean(disc, (x) => x.s.similarity.overall) + 0.15);
    expect(mean(disc, (x) => x.s.explorationBoost)).toBeGreaterThan(mean(fam, (x) => x.s.explorationBoost));
  });

  it("falls back to community rating on cold start", () => {
    const s = scoreCandidate(fragrancePlugin, [], byName("Dior Homme Intense"));
    expect(s.recommendation).toBeGreaterThan(0.5);
  });
});

describe("matching", () => {
  it("produces two-sided trades for every user in every mode, never using kept bottles", { timeout: 60_000 }, () => {
    for (const mode of RECOMMENDATION_MODES)
      for (const u of seed.users) {
        const trades = findTrades({
          plugin: fragrancePlugin,
          catalog: seed.catalog,
          comps: seed.comps,
          itemsByUser: seed.itemsByUser,
          viewerId: u.id,
          mode,
        });
        expect(trades.length, `${u.id} ${mode}`).toBeGreaterThan(3);
        for (const t of trades) {
          expect(t.me.gives.item.availability).not.toBe("keep");
          expect(t.them.gives.item.availability).not.toBe("keep");
        }
      }
  });

  it("projects the catalog into a bounded 2D map", () => {
    const proj = projectCatalog(fragrancePlugin, seed.entries);
    expect(proj.points).toHaveLength(seed.entries.length);
    for (const p of proj.points) expect(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1).toBe(true);
  });
});
