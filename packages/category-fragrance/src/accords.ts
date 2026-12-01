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

/** Plain-language explanation of each accord, for info tooltips. */
export const ACCORD_DESCRIPTIONS: Record<Accord, string> = {
  citrus: "Bright, zesty peel. Fresh and uplifting, but usually the first thing to fade.",
  aquatic: "Sea air, salt and water. Clean, cool and summery.",
  green: "Crushed leaves, stems and cut grass. Fresh, a little bitter.",
  aromatic: "Herbs like lavender, sage and rosemary. The classic barbershop freshness.",
  woody: "Dry cedar, creamy sandalwood, earthy vetiver. The backbone of many scents.",
  smoky: "Smoke, birch tar, leather and tobacco. Dark, rugged and cozy.",
  amber: "Warm resins like amber, labdanum, incense and benzoin. Glowing and rich.",
  spicy: "Pepper, cardamom, cinnamon, clove. Adds heat or sparkle.",
  gourmand: "Edible notes: vanilla, tonka, caramel, coffee, chocolate. Sweet and comforting.",
  fruity: "Apple, pear, berries, pineapple. Juicy and playful.",
  floral: "Rose, jasmine, tuberose, orange blossom. From fresh petals to heady white flowers.",
  musky: "Soft skin-like musks, powdery iris, clean laundry. The cozy trail a scent leaves.",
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
  // --- additions for the team catalog (data/fragrances.csv) ---
  "pink grapefruit": { citrus: 1 },
  "blood mandarin": { citrus: 0.9, fruity: 0.3 },
  tangerine: { citrus: 0.9, fruity: 0.2 },
  tangelo: { citrus: 0.9, fruity: 0.2 },
  citron: { citrus: 1 },
  chinotto: { citrus: 0.8, green: 0.2 },
  "lemon verbena": { citrus: 0.8, aromatic: 0.3 },
  "mandarin leaf": { citrus: 0.5, green: 0.6 },
  "marine notes": { aquatic: 1 },
  "water notes": { aquatic: 1 },
  "sea salt": { aquatic: 0.7, musky: 0.2 },
  kelp: { aquatic: 0.8, green: 0.3 },
  "mineral notes": { aquatic: 0.6, musky: 0.2 },
  "water lily": { floral: 0.6, aquatic: 0.5 },
  "blue lotus": { floral: 0.6, aquatic: 0.4 },
  melon: { fruity: 0.7, aquatic: 0.4 },
  "green notes": { green: 1 },
  "green leaves": { green: 1 },
  "green tea": { green: 0.8, aromatic: 0.3 },
  "jasmine tea": { floral: 0.6, green: 0.5 },
  "fig leaf": { green: 0.8, fruity: 0.2 },
  "apple leaf": { green: 0.7, fruity: 0.3 },
  bamboo: { green: 0.8 },
  moss: { green: 0.6, woody: 0.4 },
  "clary sage": { aromatic: 1 },
  marjoram: { aromatic: 1 },
  tarragon: { aromatic: 0.8, green: 0.2 },
  oregano: { aromatic: 0.8, spicy: 0.2 },
  yarrow: { aromatic: 0.7, green: 0.3 },
  chamomile: { aromatic: 0.6, floral: 0.3 },
  gin: { aromatic: 0.6, citrus: 0.2, green: 0.2 },
  vodka: { citrus: 0.3, aromatic: 0.3 },
  coriander: { spicy: 0.5, aromatic: 0.5 },
  pepper: { spicy: 1 },
  "white pepper": { spicy: 0.8 },
  "sichuan pepper": { spicy: 0.8, citrus: 0.2 },
  allspice: { spicy: 1 },
  caraway: { spicy: 0.8 },
  cumin: { spicy: 1 },
  chili: { spicy: 1 },
  licorice: { gourmand: 0.6, spicy: 0.4 },
  "fruity notes": { fruity: 1 },
  "tropical fruits": { fruity: 1 },
  "passion fruit": { fruity: 1 },
  "green apple": { fruity: 0.8, green: 0.5 },
  blackberry: { fruity: 1 },
  strawberry: { fruity: 1 },
  "wild strawberry": { fruity: 1 },
  "sour cherry": { fruity: 0.8, gourmand: 0.2 },
  pomegranate: { fruity: 1 },
  dates: { fruity: 0.6, gourmand: 0.6 },
  lily: { floral: 1 },
  gardenia: { floral: 1 },
  peony: { floral: 1 },
  orchid: { floral: 1 },
  "sweet pea": { floral: 1 },
  "jasmine sambac": { floral: 1 },
  "rose water": { floral: 0.9, aquatic: 0.2 },
  cyclamen: { floral: 0.8, aquatic: 0.2 },
  bellflower: { floral: 0.8, green: 0.2 },
  carnation: { floral: 0.7, spicy: 0.4 },
  mimosa: { floral: 0.8, musky: 0.2 },
  mahonial: { floral: 0.8, citrus: 0.2 },
  orris: { floral: 0.5, musky: 0.6 },
  "orris root": { floral: 0.5, musky: 0.6 },
  "vanilla orchid": { gourmand: 0.6, floral: 0.5 },
  "gourmand accord": { gourmand: 1 },
  cacao: { gourmand: 1 },
  hazelnut: { gourmand: 1 },
  "bitter almond": { gourmand: 0.8 },
  macaron: { gourmand: 1 },
  marshmallow: { gourmand: 1 },
  "marron glace": { gourmand: 1 },
  opoponax: { amber: 1 },
  cistus: { amber: 0.7, smoky: 0.3 },
  frankincense: { smoky: 0.6, amber: 0.6 },
  olibanum: { smoky: 0.6, amber: 0.6 },
  "fir resin": { amber: 0.5, green: 0.5, woody: 0.3 },
  amberwood: { amber: 0.6, woody: 0.5 },
  ambrox: { amber: 0.5, musky: 0.5, woody: 0.3 },
  "woody notes": { woody: 1 },
  "dry wood": { woody: 1 },
  "blonde woods": { woody: 0.8, musky: 0.2 },
  mahogany: { woody: 1 },
  "cashmere wood": { woody: 0.5, musky: 0.5 },
  akigalawood: { woody: 0.7, spicy: 0.3 },
  pepperwood: { spicy: 0.5, woody: 0.5 },
  papyrus: { woody: 0.6, green: 0.3, smoky: 0.3 },
  agarwood: { woody: 0.8, smoky: 0.6 },
  "birch tar": { smoky: 1, woody: 0.3 },
  civet: { musky: 0.7, smoky: 0.3 },
  ambrette: { musky: 0.8, fruity: 0.2 },
  aldehydes: { musky: 0.6, floral: 0.3 },
  "white musk": { musky: 1 },
};

/** Notes that mostly belong to an accord (weight >= 0.8), e.g. woody -> cedar, sandalwood. */
export function exampleNotes(accord: Accord, n = 4): string[] {
  return Object.entries(NOTE_ACCORDS)
    .filter(([note, mix]) => (mix[accord] ?? 0) >= 0.8 && !note.includes("notes") && !note.includes("accord"))
    .sort((a, b) => (b[1][accord] ?? 0) - (a[1][accord] ?? 0))
    .slice(0, n)
    .map(([note]) => note);
}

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
