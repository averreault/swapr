#!/usr/bin/env node
// Generates FAKE demo cellars: data/wine/cellar.csv, for the users in data/users.csv.
// Each collector gets a taste "persona" (Bordeaux lover, Burgundy fan, bubbles &
// whites...) so their cellar hangs together and the matcher has real tastes
// to work with. Deterministic: same input, same output.
// Usage: node scripts/generate-wine-cellar.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./build-fragrance-catalog.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => parseCsv(readFileSync(join(root, f), "utf8"));
const CURRENT_YEAR = 2026;

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(2026);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (lo, hi) => lo + rand() * (hi - lo);

const wineries = new Map(read("data/wine/wineries.csv").map((w) => [w.winery_id, w]));
const wines = read("data/wine/wines.csv").map((w) => ({ ...w, tier: wineries.get(w.winery_id).winery_tier, price: Number(w.release_price) }));
const users = read("data/users.csv");

const has = (w, g) => w.grapes.includes(g);
const PERSONAS = {
  bordeaux: (w) => has(w, "Cabernet") || has(w, "Merlot"),
  burgundy: (w) => has(w, "Pinot Noir") || has(w, "Chardonnay") || has(w, "Gamay"),
  italian: (w) => w.country === "Italy",
  oldWorldSavory: (w) => ["Spain", "Lebanon"].includes(w.country) || ["Rhône", "Provence"].includes(w.region) && w.wine_type === "red",
  bubblesAndWhites: (w) => ["white", "sparkling", "rose"].includes(w.wine_type),
  sweetAndAromatic: (w) => ["dessert", "fortified"].includes(w.wine_type) || has(w, "Riesling") || has(w, "Chenin"),
  everyday: (w) => w.tier === "value" || w.price <= 35,
  explorer: (w) => ["natural", "boutique"].includes(w.tier),
  newWorld: (w) => ["USA", "Australia", "Argentina", "South Africa", "New Zealand"].includes(w.country),
};
const personaNames = Object.keys(PERSONAS);

function quantity(price) {
  const r = rand();
  if (price > 150) return r < 0.7 ? 1 : 2;
  if (price > 40) return r < 0.45 ? 1 : r < 0.8 ? 2 : r < 0.95 ? 3 : 6;
  return r < 0.25 ? 1 : r < 0.55 ? 2 : r < 0.8 ? 3 : r < 0.95 ? 6 : 12;
}

function condition(vintage) {
  const age = CURRENT_YEAR - Number(vintage);
  const c = age > 15 ? between(85, 97) : age > 8 ? between(91, 99) : between(96, 100.4);
  return Math.min(100, Math.round(c));
}

const rows = [];
let id = 1;
for (const u of users) {
  const persona = personaNames[(Number(u.user_id) * 7) % personaNames.length];
  const pool = wines.filter(PERSONAS[persona]);
  const n = 4 + Math.floor(rand() * 4);
  const chosen = new Set();
  while (chosen.size < n) chosen.add(rand() < 0.75 && pool.length ? pick(pool) : pick(wines));
  for (const w of chosen) {
    const qty = quantity(w.price);
    const r = rand();
    const status = r < 0.25 ? "want" : r < 0.7 ? "open" : "not_available";
    const age = CURRENT_YEAR - Number(w.vintage);
    const growth = w.tier === "icon" ? 1 + 0.06 * age : w.tier === "value" ? 0.9 : 1 + 0.02 * age;
    const valuation = rand() < 0.55 ? Math.round(w.price * qty * growth * between(0.9, 1.25)) : "";
    rows.push([id++, u.user_id, w.wine_id, qty, condition(w.vintage), valuation, status]);
  }
}

const out = ["cellar_id,user_id,wine_id,quantity,condition,user_valuation,trade_status", ...rows.map((r) => r.join(","))].join("\n") + "\n";
writeFileSync(join(root, "data/wine/cellar.csv"), out);
console.log(`wrote data/wine/cellar.csv (${rows.length} lots for ${users.length} collectors)`);
