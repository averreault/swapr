/**
 * wine swapr: sealed bottles from people's cellars.
 *
 * Differences from fragrance, all expressed here or in @qzips/category-wine:
 * - An item is a LOT: N bottles of one wine and vintage (size = bottles),
 *   and "fill" means condition (fill level / cork / label / storage).
 * - Bottles can gain value with age; the market price comes from the wine's
 *   drinking window and producer tier, not a used-goods discount.
 * - The wheel is food pairing instead of seasons, and scorecards show vintage,
 *   region, grapes, structure and the drinking window.
 */
import {
  drinkingWindow,
  exampleNotes,
  FLAVOR_DESCRIPTIONS,
  FLAVOR_LABELS,
  loadSeed,
  PAIRING_LABELS,
  STYLE_LABELS,
  toCellarRow,
  toOwnedItem,
  winePlugin,
  type CellarRow,
  type Flavor,
} from "@qzips/category-wine";
import { readScalar, type CatalogEntry } from "@qzips/core";
import { WineBottleArt } from "@/components/wine/BottleArt";
import { FLAVOR_TINT, noteColor } from "@/components/wine/noteColors";
import { PAIRING_STYLE, PairingIcon } from "@/components/wine/PairingIcon";
import type { CategoryUI } from "./types";

const money = (v: number) => `$${Math.round(v).toLocaleString()}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const windowOf = (entry: CatalogEntry) =>
  drinkingWindow({ vintage: Number(entry.meta?.vintage ?? entry.year), drink_from: Number(entry.meta?.drinkFrom), drink_to: Number(entry.meta?.drinkTo) });

/** Release price vs. today's market price per bottle. */
export function priceFacts(entry: CatalogEntry) {
  const release = entry.retailPrice;
  const market = Number(entry.meta?.market) || release;
  return { release, market, change: release > 0 ? market / release - 1 : 0 };
}

function RetailLine({ entry }: { entry: CatalogEntry }) {
  const p = priceFacts(entry);
  const pct = Math.round(p.change * 100);
  return (
    <div className="retail-line">
      <div><span className="subtle">Release</span> <b className="tabular">{money(p.release)}</b> <span className="subtle">/ bottle (750 ml)</span></div>
      <div>
        <span className="subtle">Market now</span> <b className="tabular">≈ {money(p.market)}</b>{" "}
        {pct !== 0 && <span className={`tabular ${pct > 0 ? "up" : "down"}`}>{pct > 0 ? "▲" : "▼"} {Math.abs(pct)}%</span>}
      </div>
    </div>
  );
}

const STRUCTURE = [
  ["body", "Body", ["Light", "Full"]],
  ["tannin", "Tannin", ["Soft", "Grippy"]],
  ["acidity", "Acidity", ["Soft", "Crisp"]],
  ["sweetness", "Sweetness", ["Dry", "Sweet"]],
] as const;

/** Vintage, origin, grapes, structure and the drinking window. */
function ExtraFacts({ entry }: { entry: CatalogEntry }) {
  const m = entry.meta ?? {};
  const age = Number(m.age);
  return (
    <div className="wine-facts">
      <dl className="wine-dl">
        <div><dt>Vintage</dt><dd className="tabular">{m.vintage} <span className="subtle">· {age === 0 ? "this year" : `${plural(age, "yr")} old`}</span></dd></div>
        <div><dt>From</dt><dd>{m.appellation}{m.appellation !== m.region ? `, ${m.region}` : ""} · {m.country}</dd></div>
        <div><dt>Grapes</dt><dd>{m.grapes}</dd></div>
        <div><dt>Type</dt><dd>{STYLE_LABELS[m.type as keyof typeof STYLE_LABELS] ?? m.type} · {m.abv}% ABV{m.critic ? ` · ${m.critic} pts` : ""}</dd></div>
      </dl>
      <div className="structure">
        {STRUCTURE.map(([key, label, [lo, hi]]) => {
          const v = readScalar(entry, key) ?? 0;
          return (
            <div className="structure-row" key={key} aria-label={`${label} ${v} of 5`}>
              <span className="structure-label">{label}</span>
              <span className="structure-ends subtle">{lo}</span>
              <span className="structure-dots" aria-hidden>
                {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= v ? "on" : undefined} />)}
              </span>
              <span className="structure-ends subtle">{hi}</span>
            </div>
          );
        })}
      </div>
      <DrinkingWindow entry={entry} />
    </div>
  );
}

/** The drinking window as a bar: vintage → ready → best by, with "now" marked. */
export function DrinkingWindow({ entry }: { entry: CatalogEntry }) {
  const w = windowOf(entry);
  const vintage = Number(entry.meta?.vintage ?? entry.year);
  const span = Math.max(1, w.to - vintage);
  const left = ((w.from - vintage) / span) * 100;
  return (
    <div className="window">
      <div className="window-head">
        <span className="subtle">Drinking window</span>
        <span className={`window-chip ${w.status}`}>{w.label}</span>
      </div>
      <div className="window-bar" aria-hidden>
        <span className="window-ready" style={{ left: `${left}%`, width: `${100 - left}%` }} />
        <span className="window-now" style={{ left: `${Math.min(100, w.progress * 100)}%` }} />
      </div>
      <div className="window-scale subtle tabular"><span>{vintage}</span><span>ready {w.from}</span><span>best by {w.to}</span></div>
    </div>
  );
}

export const wineUI: CategoryUI = {
  id: "wine",
  plugin: winePlugin,
  loadData: loadSeed,
  rowToItem: (row) => toOwnedItem(row as CellarRow),
  itemToRow: toCellarRow,
  rowIdKey: "cellar_id",

  words: {
    logo: "wine",
    shelf: "cellar",
    product: "Wine",
    map: "Flavor map",
    radar: "flavors",
    condition: "condition",
    valueBasis: "recent auction and retail prices per bottle × number of bottles × condition",
  },

  featureLabels: {
    flavors: FLAVOR_LABELS,
    pairings: PAIRING_LABELS,
    style: STYLE_LABELS,
  },
  modeCopy: {
    familiar: { label: "Familiar", goal: "Close to what you rate highly", detail: "Low risk · same styles and regions" },
    balanced: { label: "Balanced", goal: "Your taste, more variety", detail: "Keeps preference fit · adds diversity" },
    discovery: { label: "Discovery", goal: "Unlike anything in your cellar", detail: "New grapes and regions · small growers" },
  },
  itemSubtitle(meta) {
    if (!meta) return "";
    const type = STYLE_LABELS[meta.type as keyof typeof STYLE_LABELS] ?? meta.type;
    return [type, `${meta.region}, ${meta.country}`].filter(Boolean).join(" · ");
  },
  describeCategory(featureKey, category) {
    if (featureKey !== "flavors") return undefined;
    const f = category as Flavor;
    const examples = exampleNotes(f, 4);
    return `${FLAVOR_DESCRIPTIONS[f]}${examples.length ? ` Notes like ${examples.join(", ")}.` : ""}`;
  },
  tint: (c) => FLAVOR_TINT[c] ?? "#999",
  noteColor,
  groupLabels: { primary: "Fruit", secondary: "Craft", tertiary: "Aged" },

  wheel: {
    style: (c) => PAIRING_STYLE[c],
    icon: (c, size, x, y) => <PairingIcon pairing={c} size={size} x={x} y={y} />,
    badgePrefix: "Best with",
    shelfPrefix: "Your cellar pairs best with",
    allLabel: "Food-friendly",
    summaryPrefix: "best with",
    info: {
      title: "Food pairing",
      body: (
        <>
          What people drink it with: seafood, poultry (and pork), red meat, cheese, spicy food or dessert. A bigger
          wedge means a bigger share of the votes. When there's a dark outline, it shows the comparison (for example
          your cellar), and a pairing marked <b>gap</b> is one your cellar is short on.
        </>
      ),
    },
  },

  amount: {
    text: (item) => `${plural(Math.round(item.size), "bottle")} · ${Math.round(item.fill * 100)}% condition`,
    sizeLabel: "Bottles",
    fillLabel: "Condition (%)",
    sizeDefault: 1,
    sizeMax: 120,
    pro: (fill) => (fill >= 0.97 ? "Pristine condition: full fill, clean cork and label" : fill >= 0.92 ? `Good condition (${Math.round(fill * 100)}%)` : null),
  },

  Art: WineBottleArt,
  RetailLine,
  ExtraFacts,
  compareRows(entry) {
    const p = priceFacts(entry);
    const m = entry.meta ?? {};
    return [
      { label: "Release", value: `${money(p.release)} / btl` },
      { label: "Market now", value: `≈ ${money(p.market)} / btl` },
      { label: "Vintage", value: `${m.vintage} (${plural(Number(m.age), "yr")})` },
      { label: "From", value: `${m.region}, ${m.country}` },
      { label: "Grapes", value: String(m.grapes ?? "") },
      { label: "Drinking window", value: windowOf(entry).label },
      { label: "Rating", value: `${m.rating}★ (${entry.dataPoints.toLocaleString()})${m.critic ? ` · ${m.critic} pts` : ""}` },
    ];
  },
  extraPros(entry, item) {
    const out: string[] = [];
    const w = windowOf(entry);
    if (w.status === "peak" || w.status === "ready") out.push(`Ready to open: drinking well until ${w.to}`);
    else if (w.status === "hold") out.push(`Built to age: still improving until ${w.from}+`);
    const p = priceFacts(entry);
    if (p.change >= 0.25) out.push(`Worth ${Math.round(p.change * 100)}% more than its release price`);
    if (Number(entry.meta?.critic) >= 95) out.push(`Critics love it: ${entry.meta?.critic} points`);
    if (item.size >= 3) out.push(`${item.size} bottles: one to open now, more to cellar`);
    return out;
  },
  // A Napa icon and a crowd-pleasing Napa Cab at a quarter of the price.
  compareDefaults: ["Opus One 2019", "Caymus Cabernet Sauvignon 2021"],
};
