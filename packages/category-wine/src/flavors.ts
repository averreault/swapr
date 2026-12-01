/**
 * Flavor families are not stored in the database; they are derived from the
 * tasting notes, the same way fragrance accords come from the note pyramid.
 *
 * Notes are grouped the way sommeliers (WSET) describe aromas:
 *   primary   = from the grape (fruit, flowers, herbs, minerality)
 *   secondary = from winemaking (oak, lees, malolactic: vanilla, toast, butter)
 *   tertiary  = from age (leather, tobacco, forest floor, dried fruit, honey)
 *
 * The 12 families are ordered so neighbors are related, which keeps the radar
 * readable: whites bulge toward citrus / orchard / mineral (top), big reds
 * toward black fruit / oak / earth (bottom).
 */
export const FLAVORS = [
  "citrus",
  "orchard",
  "tropical",
  "floral",
  "red-fruit",
  "black-fruit",
  "dried-fruit",
  "spice",
  "oak",
  "earth",
  "herbal",
  "mineral",
] as const;
export type Flavor = (typeof FLAVORS)[number];

export const FLAVOR_LABELS: Record<Flavor, string> = {
  citrus: "Citrus",
  orchard: "Orchard / Stone fruit",
  tropical: "Tropical",
  floral: "Floral",
  "red-fruit": "Red fruit",
  "black-fruit": "Black fruit",
  "dried-fruit": "Dried fruit / Honey",
  spice: "Spice",
  oak: "Oak / Toast",
  earth: "Earth / Savory",
  herbal: "Herbal / Green",
  mineral: "Mineral",
};

/** Plain-language explanation of each family, for info tooltips. */
export const FLAVOR_DESCRIPTIONS: Record<Flavor, string> = {
  citrus: "Lemon, lime, grapefruit. The zip of crisp whites, sparkling wine and young Riesling.",
  orchard: "Apple, pear, quince, peach, apricot. The core of Chardonnay, Chenin Blanc and Champagne.",
  tropical: "Pineapple, mango, passion fruit, lychee. Warm-climate whites and Sauvignon Blanc from New Zealand.",
  floral: "Violet, rose, honeysuckle, white flowers. Perfume in Nebbiolo, Viognier, Riesling and fine Bordeaux.",
  "red-fruit": "Cherry, raspberry, strawberry, cranberry. Pinot Noir, Sangiovese, Grenache, Gamay and rosé.",
  "black-fruit": "Blackcurrant (cassis), blackberry, plum, blueberry. Cabernet, Syrah, Malbec and port.",
  "dried-fruit": "Raisin, fig, prune, honey, marmalade. Dried-grape wines like Amarone, sweet wines and old bottles.",
  spice: "Black pepper, licorice, clove, cinnamon. Syrah's pepper, Zinfandel's spice, oak's sweet spice.",
  oak: "Vanilla, toast, cedar, mocha, butter, brioche. Comes from barrels and lees, not the grape.",
  earth: "Leather, tobacco, forest floor, mushroom, tar. Savory notes that grow as a wine ages.",
  herbal: "Cut grass, mint, eucalyptus, garrigue (wild Mediterranean herbs), olive, bell pepper.",
  mineral: "Wet stone, chalk, flint, slate, graphite, salinity. Cool sites like Chablis, the Mosel and Champagne.",
};

type Mix = Partial<Record<Flavor, number>>;

export const NOTE_FLAVORS: Record<string, Mix> = {
  // citrus
  lemon: { citrus: 1 },
  lime: { citrus: 1 },
  grapefruit: { citrus: 1 },
  "orange peel": { citrus: 0.8, spice: 0.2 },
  "lemon curd": { citrus: 0.7, oak: 0.3 },
  marmalade: { citrus: 0.5, "dried-fruit": 0.5 },
  // orchard / stone fruit
  "green apple": { orchard: 0.8, citrus: 0.3 },
  apple: { orchard: 1 },
  "red apple": { orchard: 1 },
  pear: { orchard: 1 },
  quince: { orchard: 0.9, floral: 0.1 },
  peach: { orchard: 1 },
  "white peach": { orchard: 0.9, floral: 0.2 },
  apricot: { orchard: 1 },
  // tropical
  pineapple: { tropical: 1 },
  mango: { tropical: 1 },
  "passion fruit": { tropical: 1 },
  lychee: { tropical: 0.7, floral: 0.3 },
  melon: { tropical: 0.8, orchard: 0.2 },
  banana: { tropical: 1 },
  watermelon: { "red-fruit": 0.5, tropical: 0.5 },
  gooseberry: { herbal: 0.5, citrus: 0.5 },
  // floral
  "white flowers": { floral: 1 },
  honeysuckle: { floral: 1 },
  "orange blossom": { floral: 0.9, citrus: 0.2 },
  violet: { floral: 1 },
  rose: { floral: 1 },
  lavender: { floral: 0.5, herbal: 0.5 },
  // red fruit
  "red cherry": { "red-fruit": 1 },
  "sour cherry": { "red-fruit": 0.9, herbal: 0.1 },
  raspberry: { "red-fruit": 1 },
  strawberry: { "red-fruit": 1 },
  cranberry: { "red-fruit": 1 },
  pomegranate: { "red-fruit": 1 },
  // black fruit
  blackcurrant: { "black-fruit": 1 },
  blackberry: { "black-fruit": 1 },
  "black cherry": { "black-fruit": 0.8, "red-fruit": 0.2 },
  plum: { "black-fruit": 0.9, "red-fruit": 0.1 },
  blueberry: { "black-fruit": 1 },
  mulberry: { "black-fruit": 1 },
  // dried fruit / honey
  raisin: { "dried-fruit": 1 },
  fig: { "dried-fruit": 0.8, "black-fruit": 0.2 },
  prune: { "dried-fruit": 1 },
  "dried cherry": { "dried-fruit": 0.6, "red-fruit": 0.4 },
  honey: { "dried-fruit": 0.6, floral: 0.4 },
  marzipan: { oak: 0.5, orchard: 0.3, "dried-fruit": 0.2 },
  // spice
  "black pepper": { spice: 1 },
  "white pepper": { spice: 0.9, herbal: 0.1 },
  licorice: { spice: 0.7, "black-fruit": 0.3 },
  "baking spice": { spice: 0.8, oak: 0.3 },
  cinnamon: { spice: 1 },
  clove: { spice: 1 },
  saffron: { spice: 0.7, floral: 0.3 },
  // oak / winemaking
  oak: { oak: 1 },
  vanilla: { oak: 1 },
  toast: { oak: 1 },
  cedar: { oak: 0.8, earth: 0.2 },
  smoke: { oak: 0.7, earth: 0.3 },
  coconut: { oak: 0.8, tropical: 0.2 },
  mocha: { oak: 0.8, earth: 0.2 },
  chocolate: { oak: 0.7, "dried-fruit": 0.2, earth: 0.1 },
  caramel: { oak: 0.8, "dried-fruit": 0.2 },
  butter: { oak: 0.9 },
  cream: { oak: 0.7, orchard: 0.2 },
  brioche: { oak: 0.9 },
  biscuit: { oak: 0.9 },
  almond: { oak: 0.6, "dried-fruit": 0.4 },
  hazelnut: { oak: 0.6, "dried-fruit": 0.4 },
  // earth / savory (mostly tertiary)
  leather: { earth: 1 },
  tobacco: { earth: 0.8, spice: 0.2 },
  "forest floor": { earth: 1 },
  mushroom: { earth: 1 },
  earth: { earth: 1 },
  game: { earth: 1 },
  tar: { earth: 0.8, spice: 0.2 },
  // herbal / green
  "cut grass": { herbal: 1 },
  herbs: { herbal: 1 },
  garrigue: { herbal: 0.9, spice: 0.1 },
  mint: { herbal: 1 },
  olive: { herbal: 0.8, earth: 0.2 },
  // mineral
  "wet stone": { mineral: 1 },
  chalk: { mineral: 1 },
  flint: { mineral: 0.8, oak: 0.2 },
  slate: { mineral: 1 },
  "oyster shell": { mineral: 1 },
  saline: { mineral: 1 },
  graphite: { mineral: 0.8, earth: 0.2 },
  petrol: { mineral: 0.8, "dried-fruit": 0.2 },
};

/** Notes that mostly belong to a family (weight >= 0.8), e.g. oak -> vanilla, toast. */
export function exampleNotes(flavor: Flavor, n = 4): string[] {
  return Object.entries(NOTE_FLAVORS)
    .filter(([, mix]) => (mix[flavor] ?? 0) >= 0.8)
    .sort((a, b) => (b[1][flavor] ?? 0) - (a[1][flavor] ?? 0))
    .slice(0, n)
    .map(([note]) => note);
}

/** Primary aromas define a wine most; secondary and tertiary add detail. */
export const AROMA_WEIGHT = { primary: 1.0, secondary: 0.8, tertiary: 0.9 } as const;

export interface AromaGroups {
  primary: string[];
  secondary: string[];
  tertiary: string[];
}

export function deriveFlavors(p: AromaGroups): { flavors: Record<Flavor, number>; unknown: string[] } {
  const acc = Object.fromEntries(FLAVORS.map((f) => [f, 0])) as Record<Flavor, number>;
  const unknown: string[] = [];
  for (const tier of ["primary", "secondary", "tertiary"] as const) {
    for (const note of p[tier]) {
      const mix = NOTE_FLAVORS[note];
      if (!mix) {
        unknown.push(note);
        continue;
      }
      for (const [f, w] of Object.entries(mix)) acc[f as Flavor] += w! * AROMA_WEIGHT[tier];
    }
  }
  const max = Math.max(...Object.values(acc));
  if (max > 0) for (const f of FLAVORS) acc[f] = Math.round((acc[f] / max) * 100) / 100;
  return { flavors: acc, unknown };
}
