/**
 * scent swapr: partly used fragrance bottles.
 */
import {
  ACCORD_DESCRIPTIONS,
  ACCORD_LABELS,
  exampleNotes,
  fragrancePlugin,
  loadSeed,
  toCollectionRow,
  toOwnedItem,
  type Accord,
  type CollectionRow,
} from "@qzips/category-fragrance";
import type { CatalogEntry } from "@qzips/core";
import { AccordIcon, hasAccordIcon } from "@/components/fragrance/AccordIcon";
import { FragranceBottleArt } from "@/components/fragrance/BottleArt";
import { noteColor } from "@/components/fragrance/noteColors";
import { SEASON_STYLE, SeasonIcon } from "@/components/fragrance/SeasonIcon";
import { ACCORD_TINT } from "@/components/fragrance/tints";
import type { CategoryUI } from "./types";

const ML_PER_FL_OZ = 29.5735;
const money = (v: number) => `$${Math.round(v)}`;

/** Retail price, reference size and retail price per fluid ounce. */
export function retailFacts(entry: CatalogEntry) {
  const oz = entry.retailSize / ML_PER_FL_OZ;
  return {
    price: entry.retailPrice,
    sizeMl: entry.retailSize,
    sizeOz: Math.round(oz * 10) / 10,
    perOz: oz > 0 ? entry.retailPrice / oz : 0,
  };
}

function RetailLine({ entry }: { entry: CatalogEntry }) {
  const r = retailFacts(entry);
  return (
    <div className="retail-line">
      <div><span className="subtle">Retail</span> <b className="tabular">{money(r.price)}</b> <span className="subtle">· {r.sizeMl} ml ({r.sizeOz} fl oz)</span></div>
      <div><span className="subtle">Per fl oz</span> <b className="tabular">${r.perOz.toFixed(2)}</b></div>
    </div>
  );
}

export const fragranceUI: CategoryUI = {
  id: "fragrance",
  plugin: fragrancePlugin,
  loadData: loadSeed,
  rowToItem: (row) => toOwnedItem(row as CollectionRow),
  itemToRow: toCollectionRow,
  rowIdKey: "bottle_id",

  words: {
    logo: "scent",
    shelf: "shelf",
    product: "Fragrance",
    map: "Scent map",
    radar: "accords",
    condition: "fill",
    valueBasis: "resale prices × how full it is",
  },

  featureLabels: {
    accords: ACCORD_LABELS,
    seasons: { spring: "Spring", summer: "Summer", fall: "Fall", winter: "Winter" },
    gender: { masculine: "Masculine", feminine: "Feminine" },
  },
  modeCopy: {
    familiar: { label: "Familiar", goal: "Close to what you rate highly", detail: "Low risk · high preference match" },
    balanced: { label: "Balanced", goal: "Your taste, more variety", detail: "Keeps preference fit · adds diversity" },
    discovery: { label: "Discovery", goal: "Unlike anything on your shelf", detail: "New scent profiles · niche houses" },
  },
  itemSubtitle: (meta) => (meta ? [meta.concentration, meta.gender, meta.tier].filter(Boolean).join(" · ") : ""),
  describeCategory(featureKey, category) {
    if (featureKey !== "accords") return undefined;
    const a = category as Accord;
    const examples = exampleNotes(a, 4);
    return `${ACCORD_DESCRIPTIONS[a]}${examples.length ? ` Notes like ${examples.join(", ")}.` : ""}`;
  },
  categoryIcon(featureKey, category, size, x, y) {
    if (featureKey !== "accords" || !hasAccordIcon(category)) return null;
    return <AccordIcon accord={category} size={size} x={x} y={y} />;
  },
  tint: (c) => ACCORD_TINT[c] ?? "#999",
  noteColor,
  groupLabels: { top: "Top", middle: "Heart", base: "Base" },

  wheel: {
    style: (c) => SEASON_STYLE[c],
    icon: (c, size, x, y) => <SeasonIcon season={c} size={size} x={x} y={y} />,
    badgePrefix: "Best in",
    shelfPrefix: "Your shelf leans",
    allLabel: "All-season",
    summaryPrefix: "mostly",
    info: {
      title: "Seasons",
      body: (
        <>
          When people say this is best worn: green for spring, yellow for summer, orange for fall and light blue for
          winter. A bigger wedge means a bigger share of the votes. When there's a dark outline, it shows the
          comparison (for example your shelf), and a season marked <b>gap</b> is one your shelf is short on.
        </>
      ),
    },
  },

  amount: {
    text: (item) => `${Math.round(item.fill * 100)}% of ${item.size} ml`,
    sizeLabel: "Size (ml)",
    fillLabel: "Fill (%)",
    sizeDefault: 100,
    sizeMax: 1000,
    pro: (fill) => (fill >= 0.75 ? `Mostly full: about ${Math.round(fill * 100)}% left` : null),
  },

  Art: FragranceBottleArt,
  RetailLine,
  compareRows(entry) {
    const r = retailFacts(entry);
    return [
      { label: "Retail", value: `$${r.price} · ${r.sizeMl} ml` },
      { label: "Per fl oz", value: `$${r.perOz.toFixed(2)}` },
      { label: "Type", value: fragranceUI.itemSubtitle(entry.meta) },
      { label: "Rating", value: `${entry.meta?.rating} (${entry.dataPoints.toLocaleString()})` },
    ];
  },
  // A known designer scent and its budget clone.
  compareDefaults: ["Sauvage Elixir", "Asad"],
};
