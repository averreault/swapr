import { describe, expect, it } from "vitest";
import {
  buildProfile,
  findTrades,
  projectCatalog,
  scoreCandidate,
  similarity,
  valueItem,
} from "@qzips/core";
import { fragrancePlugin, loadSeed } from "../src";

const seed = loadSeed();
const resolved = (userId: string) =>
  seed.itemsByUser.get(userId)!.map((item) => ({ item, entry: seed.catalog.get(item.catalogId)! }));

describe("fragrance seed", () => {
  it("maps every note to an accord", () => {
    expect([...seed.warnings.unknownNotes.entries()]).toEqual([]);
  });

  it("rates a clone as closer than an opposite", () => {
    const g = (id: string) => seed.catalog.get(id)!;
    const clone = similarity(fragrancePlugin, g("creed-aventus"), g("cdnim")).overall;
    const opposite = similarity(fragrancePlugin, g("creed-aventus"), g("grand-soir")).overall;
    expect(clone).toBeGreaterThan(0.75);
    expect(opposite).toBeLessThan(clone - 0.3);
  });

  it("finds Avery's summer gap", () => {
    const p = buildProfile(fragrancePlugin, resolved("u-avery"));
    expect(p.gaps.seasons!.map((g) => g.category)).toContain("summer");
  });

  it("values a half-used bottle below half retail, with a range", () => {
    const e = seed.catalog.get("dior-sauvage")!;
    const v = valueItem({ size: 100, fill: 0.5 }, e, seed.comps, fragrancePlugin.valuation);
    expect(v.estimate).toBeLessThan(e.retailPrice / 2);
    expect(v.low).toBeLessThan(v.estimate);
    expect(v.high).toBeGreaterThan(v.estimate);
  });

  it("produces two-sided trades for every user, never using kept bottles", () => {
    for (const u of seed.users) {
      const trades = findTrades({
        plugin: fragrancePlugin,
        catalog: seed.catalog,
        comps: seed.comps,
        itemsByUser: seed.itemsByUser,
        viewerId: u.id,
      });
      expect(trades.length).toBeGreaterThan(3);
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

  it("falls back to community rating on cold start", () => {
    const s = scoreCandidate(fragrancePlugin, [], seed.catalog.get("layton")!);
    expect(s.recommendation).toBeGreaterThan(0.5);
  });

  it("scores a summer scent as gap-filling for a winter-only collection", () => {
    const items = resolved("u-avery");
    const summer = scoreCandidate(fragrancePlugin, items, seed.catalog.get("virgin-island-water")!);
    const winter = scoreCandidate(fragrancePlugin, items, seed.catalog.get("grand-soir")!);
    expect(summer.gapFill).toBeGreaterThan(winter.gapFill);
    expect(summer.novelty).toBeGreaterThan(winter.novelty);
  });
});
