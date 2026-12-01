/**
 * Accords are not stored in the database; they are derived from the note
 * pyramid. Each note maps to one or more accord families with a weight.
 *
 * The 12 families are ordered so neighbors are related (fresh -> green ->
 * woody -> warm -> sweet -> floral -> soft), which makes the radar readable:
 * a "fresh" collection bulges top-right, a "warm" one bottom-left.
 */
export const ACCORDS = [
  "citrus",
  "aquatic",
  "green",
  "aromatic",
  "woody",
  "smoky",
  "amber",
  "spicy",
  "gourmand",
  "fruity",
  "floral",
  "musky",
] as const;
export type Accord = (typeof ACCORDS)[number];

export const ACCORD_LABELS: Record<Accord, string> = {
  citrus: "Citrus",
  aquatic: "Aquatic",
  green: "Green",
  aromatic: "Aromatic",
  woody: "Woody",
  smoky: "Smoky / Leather",
  amber: "Amber / Resin",
  spicy: "Spicy",
  gourmand: "Gourmand",
  fruity: "Fruity",
  floral: "Floral",
  musky: "Musky / Powdery",
};

type Mix = Partial<Record<Accord, number>>;

export const NOTE_ACCORDS: Record<string, Mix> = {
  // citrus
  bergamot: { citrus: 1 },
  lemon: { citrus: 1 },
  grapefruit: { citrus: 1 },
  mandarin: { citrus: 0.9, fruity: 0.2 },
  orange: { citrus: 0.9, fruity: 0.2 },
  lime: { citrus: 1, green: 0.2 },
  yuzu: { citrus: 1 },
  neroli: { citrus: 0.5, floral: 0.6 },
  petitgrain: { citrus: 0.6, green: 0.4 },
  elemi: { citrus: 0.4, spicy: 0.3, amber: 0.3 },
  // aquatic
  "sea notes": { aquatic: 1 },
  salt: { aquatic: 0.7, musky: 0.2 },
  lotus: { floral: 0.6, aquatic: 0.4 },
  // green / aromatic
  mint: { aromatic: 0.7, green: 0.4 },
  lavender: { aromatic: 1, floral: 0.3 },
  sage: { aromatic: 1 },
  rosemary: { aromatic: 1, green: 0.3 },
  juniper: { aromatic: 0.6, green: 0.4 },
  geranium: { floral: 0.5, aromatic: 0.5, green: 0.2 },
  "violet leaf": { green: 1 },
  galbanum: { green: 1 },
  tea: { green: 0.8, aromatic: 0.3 },
  fig: { green: 0.6, fruity: 0.4 },
  pine: { woody: 0.6, green: 0.6 },
  cypress: { woody: 0.7, green: 0.3 },
  oakmoss: { green: 0.5, woody: 0.5 },
  // fruity
  apple: { fruity: 1 },
  pineapple: { fruity: 1 },
  blackcurrant: { fruity: 0.9, green: 0.2 },
  pear: { fruity: 1 },
  peach: { fruity: 1 },
  mango: { fruity: 0.8, green: 0.3 },
  raspberry: { fruity: 1 },
  cherry: { fruity: 0.7, gourmand: 0.4 },
  lychee: { fruity: 0.8, floral: 0.2 },
  plum: { fruity: 0.8, gourmand: 0.2 },
  coconut: { gourmand: 0.6, fruity: 0.3 },
  // spicy
  "pink pepper": { spicy: 0.8 },
  "black pepper": { spicy: 1 },
  cardamom: { spicy: 0.8, aromatic: 0.3 },
  cinnamon: { spicy: 1, gourmand: 0.3 },
  nutmeg: { spicy: 1 },
  clove: { spicy: 1 },
  saffron: { spicy: 0.7, amber: 0.3, smoky: 0.2 },
  ginger: { spicy: 0.8, citrus: 0.2 },
  // floral
  rose: { floral: 1 },
  jasmine: { floral: 1 },
  tuberose: { floral: 1 },
  "orange blossom": { floral: 1, citrus: 0.2 },
  iris: { floral: 0.5, musky: 0.6 },
  violet: { floral: 0.7, musky: 0.3 },
  "lily of the valley": { floral: 1, green: 0.2 },
  freesia: { floral: 1 },
  "ylang-ylang": { floral: 1 },
  magnolia: { floral: 1 },
  osmanthus: { floral: 0.7, fruity: 0.4 },
  heliotrope: { floral: 0.4, gourmand: 0.4, musky: 0.3 },
  // gourmand
  vanilla: { gourmand: 0.8, amber: 0.5 },
  "tonka bean": { gourmand: 0.8, amber: 0.4 },
  caramel: { gourmand: 1 },
  praline: { gourmand: 1 },
  chocolate: { gourmand: 1 },
  coffee: { gourmand: 0.8, smoky: 0.2 },
  honey: { gourmand: 0.7, floral: 0.2, amber: 0.2 },
  almond: { gourmand: 1 },
  rum: { gourmand: 0.6, spicy: 0.2 },
  // amber / resin
  amber: { amber: 1 },
  labdanum: { amber: 0.8, smoky: 0.3 },
  benzoin: { amber: 0.8, gourmand: 0.3 },
  incense: { smoky: 0.6, amber: 0.6 },
  myrrh: { amber: 0.7, smoky: 0.3 },
  ambroxan: { amber: 0.5, musky: 0.5, woody: 0.3 },
  ambergris: { amber: 0.4, aquatic: 0.3, musky: 0.4 },
  // woody
  cedar: { woody: 1 },
  sandalwood: { woody: 0.9, musky: 0.2 },
  vetiver: { woody: 0.8, green: 0.3, smoky: 0.3 },
  patchouli: { woody: 0.8, amber: 0.2 },
  "guaiac wood": { woody: 0.7, smoky: 0.5 },
  oud: { woody: 0.8, smoky: 0.6 },
  cashmeran: { woody: 0.5, musky: 0.5 },
  // smoky / leather
  birch: { smoky: 0.8, woody: 0.3 },
  leather: { smoky: 0.8, musky: 0.2 },
  suede: { musky: 0.5, smoky: 0.4 },
  tobacco: { smoky: 0.6, gourmand: 0.3, spicy: 0.2 },
  smoke: { smoky: 1 },
  // musky
  musk: { musky: 1 },
};

/** Base notes last longest and define a scent; top notes fade in minutes. */
export const PYRAMID_WEIGHT = { top: 0.7, middle: 0.9, base: 1.0 } as const;

export interface NotePyramid {
  top: string[];
  middle: string[];
  base: string[];
}

export function deriveAccords(p: NotePyramid): { accords: Record<Accord, number>; unknown: string[] } {
  const acc = Object.fromEntries(ACCORDS.map((a) => [a, 0])) as Record<Accord, number>;
  const unknown: string[] = [];
  for (const tier of ["top", "middle", "base"] as const) {
    for (const note of p[tier]) {
      const mix = NOTE_ACCORDS[note];
      if (!mix) {
        unknown.push(note);
        continue;
      }
      for (const [a, w] of Object.entries(mix)) acc[a as Accord] += w! * PYRAMID_WEIGHT[tier];
    }
  }
  const max = Math.max(...Object.values(acc));
  if (max > 0) for (const a of ACCORDS) acc[a] = Math.round((acc[a] / max) * 100) / 100;
  return { accords: acc, unknown };
}
