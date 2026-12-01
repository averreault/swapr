import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildProfile, findTrades, projectCatalog, RECOMMENDATION_MODES, similarity, valueItem } from "@qzips/core";
import { CURRENT_YEAR, drinkingWindow, loadSeed, marketPrice, winePlugin } from "../src";

const seed = loadSeed();
const csvRows = (f: string) => readFileSync(join(__dirname, "../../../data", f), "utf8").trim().split(/\r?\n/).length - 1;
const byName = (name: string) => {
  const e = seed.entries.find((x) => x.name === name);
  if (!e) throw new Error(`no wine named ${name}`);
  return e;
};
const lot = (name: string, size = 1, fill = 1) => ({ item: { size, fill }, entry: byName(name) });

describe("wine catalog (data/wine/*.csv)", () => {
  it("loads every row from the CSVs", () => {
    expect(seed.entries).toHaveLength(csvRows("wine/wines.csv"));
    expect(seed.rows.wineries).toHaveLength(csvRows("wine/wineries.csv"));
    expect(seed.users).toHaveLength(csvRows("users.csv"));
    expect([...seed.itemsByUser.values()].flat()).toHaveLength(csvRows("wine/cellar.csv"));
  });

  it("maps every tasting note to a flavor family", () => {
    expect(Object.fromEntries(seed.warnings.unknownNotes)).toEqual({});
  });

  it("every cellar line points at a real wine and user", () => {
    const userIds = new Set(seed.users.map((u) => u.id));
    for (const items of seed.itemsByUser.values())
      for (const i of items) {
        expect(seed.catalog.has(i.catalogId)).toBe(true);
        expect(userIds.has(i.ownerId)).toBe(true);
        expect(i.size).toBeGreaterThanOrEqual(1);
        expect(i.fill).toBeGreaterThan(0.5);
      }
  });

  it("has sane structure, windows and prices", () => {
    for (const w of seed.rows.wines) {
      for (const k of ["body", "tannin", "acidity", "sweetness"] as const) expect(w[k]).toBeGreaterThanOrEqual(1);
      expect(w.drink_to).toBeGreaterThan(w.drink_from);
      expect(w.drink_from).toBeGreaterThanOrEqual(w.vintage);
      expect(w.release_price).toBeGreaterThan(0);
    }
  });
});

describe("wine as a product", () => {
  it("styles cluster: a Champagne is closer to another Champagne than to Barolo", () => {
    const dp = byName("Dom Pérignon 2013");
    expect(similarity(winePlugin, dp, byName("Veuve Clicquot La Grande Dame 2015")).overall).toBeGreaterThan(
      similarity(winePlugin, dp, byName("G.D. Vajra Barolo Albe 2019")).overall + 0.25,
    );
  });

  it("two vintages of the same wine are near-twins", () => {
    expect(similarity(winePlugin, byName("Sassicaia 2018"), byName("Sassicaia 2016")).overall).toBeGreaterThan(0.85);
  });

  it("icons appreciate in their window; value wines don't", () => {
    const margaux = seed.rows.wines.find((w) => w.wine_id === "1")!;
    expect(marketPrice(margaux, "icon")).toBeGreaterThan(margaux.release_price);
    const angel = seed.rows.wines.find((w) => w.wine_name === "Whispering Angel")!;
    expect(marketPrice({ ...angel, drink_to: 2025 }, "value", CURRENT_YEAR)).toBeLessThan(angel.release_price);
  });

  it("drinking window: young Grange is a hold, mature Musar is ready", () => {
    expect(drinkingWindow({ vintage: 2017, drink_from: 2027, drink_to: 2060 }).status).toBe("hold");
    expect(["ready", "peak", "late"]).toContain(drinkingWindow({ vintage: 2000, drink_from: 2010, drink_to: 2035 }).status);
    expect(drinkingWindow({ vintage: 2015, drink_from: 2016, drink_to: 2020 }).status).toBe("past");
  });

  it("values a lot per bottle, discounted by condition", () => {
    const comps = seed.comps;
    const one = valueItem(lot("Château Lynch-Bages 2016").item, byName("Château Lynch-Bages 2016"), comps, winePlugin.valuation);
    const six = valueItem({ size: 6, fill: 1 }, byName("Château Lynch-Bages 2016"), comps, winePlugin.valuation);
    const tired = valueItem({ size: 1, fill: 0.85 }, byName("Château Lynch-Bages 2016"), comps, winePlugin.valuation);
    expect(six.estimate).toBeCloseTo(one.estimate * 6, 0);
    expect(tired.estimate).toBeLessThan(one.estimate);
    expect(one.basis).toBe("comps");
  });

  it("cellar profiles reflect what people own", () => {
    const reds = buildProfile(winePlugin, [lot("Opus One 2019"), lot("Penfolds Grange 2017"), lot("Caymus Cabernet Sauvignon 2021")].map((r) => ({
      entry: r.entry,
      item: { id: r.entry.id, ownerId: "x", catalogId: r.entry.id, size: 1, fill: 1, availability: "keep" as const },
    })));
    expect(reds.distributions.pairings!.redmeat).toBeGreaterThan(reds.distributions.pairings!.seafood!);
    expect(reds.weightedSets.flavors!["black-fruit"]).toBeGreaterThan(reds.weightedSets.flavors!.citrus ?? 0);
  });

  it("finds trades for every collector in every mode", () => {
    for (const mode of RECOMMENDATION_MODES) {
      const t = findTrades({ plugin: winePlugin, catalog: seed.catalog, comps: seed.comps, itemsByUser: seed.itemsByUser, viewerId: "1", mode, limit: 10 });
      expect(t.length).toBeGreaterThan(0);
    }
  });

  it("projects to a labeled 2-D flavor map", () => {
    const p = projectCatalog(winePlugin, seed.entries);
    expect(p.points).toHaveLength(seed.entries.length);
    expect(p.axes[0].negative.length + p.axes[0].positive.length).toBeGreaterThan(0);
  });
});
