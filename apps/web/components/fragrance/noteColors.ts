/**
 * A color for each note, so chips read at a glance: cherry is red, mango is
 * orange, vetiver is earthy green. Notes not listed fall back to the color
 * of their main accord. The note's name is always shown; color only helps.
 */
import { NOTE_ACCORDS } from "@qzips/category-fragrance";

const NOTE_COLOR: Record<string, string> = {
  // citrus
  bergamot: "#b5c94a", lemon: "#f2d43d", lime: "#7cbf3a", grapefruit: "#f2846b", "pink grapefruit": "#f39a9a",
  orange: "#f7941d", mandarin: "#f9a03f", tangerine: "#f7901e", tangelo: "#f68b2c", "blood mandarin": "#e2552b",
  yuzu: "#e9cf3a", citron: "#e3d64a", neroli: "#f4dca0", petitgrain: "#a9c56a", chinotto: "#e07a2e",
  "lemon verbena": "#c6d65a",
  // fruit
  cherry: "#d32f4a", "sour cherry": "#c2273f", raspberry: "#d63a6b", strawberry: "#e8475f", "wild strawberry": "#e8475f",
  blackberry: "#5b2a5e", blackcurrant: "#4a2c5e", plum: "#7b3f7a", pomegranate: "#b8233b", apple: "#e0533f",
  "green apple": "#8cc63f", pear: "#c3cf55", peach: "#f6a96b", mango: "#f59f1f", pineapple: "#f2c12e",
  melon: "#a8d88e", "passion fruit": "#9b59b6", lychee: "#f0b8c8", coconut: "#e9dcc5", dates: "#8a5a2b",
  "tropical fruits": "#f5a623", "fruity notes": "#e46a8a",
  // flowers
  rose: "#e1477a", "rose water": "#f08fb0", jasmine: "#efe4b0", "jasmine sambac": "#efe4b0", tuberose: "#ece3c8",
  gardenia: "#efe8d2", "orange blossom": "#f8d9a8", iris: "#8e7cc3", orris: "#8e7cc3", "orris root": "#8e7cc3",
  violet: "#7e57c2", "violet leaf": "#5e8c4a", lavender: "#9b8ad6", lily: "#f4ecd8", "lily of the valley": "#e8f0d0",
  "water lily": "#bfe3e8", lotus: "#f2b8c8", "blue lotus": "#6f8fd6", peony: "#f3a0bf", magnolia: "#f1d2db",
  mimosa: "#f5d230", "ylang-ylang": "#efcc5c", freesia: "#e9c3e0", orchid: "#c27bd0", "vanilla orchid": "#e8d3a8",
  osmanthus: "#f2a340", heliotrope: "#b39ddb", carnation: "#e05a6a", cyclamen: "#d96ba0", "sweet pea": "#f0a8c8",
  bellflower: "#8a8fe0", mahonial: "#f0e0a0", geranium: "#e06a8a",
  // sweet / gourmand
  vanilla: "#e9d3a0", "tonka bean": "#8b5a2b", caramel: "#c47a2c", praline: "#b07a46", chocolate: "#5d3a1a",
  cacao: "#5d3a1a", coffee: "#4b2e1f", honey: "#e3a01f", almond: "#e2c9a3", "bitter almond": "#d8bd92",
  hazelnut: "#a0703c", licorice: "#3a2a2a", marshmallow: "#f4e6ee", macaron: "#f2b8c8", "marron glace": "#9a6b3e",
  "gourmand accord": "#b07a46", rum: "#a0522d", cognac: "#b5651d",
  // spice
  cinnamon: "#b5542a", cardamom: "#8fb35a", "pink pepper": "#f08aa0", "black pepper": "#4a4a4a", pepper: "#5a5a5a",
  "white pepper": "#cfc8b8", "sichuan pepper": "#b8462e", nutmeg: "#9c6b3e", clove: "#6b3a2a", saffron: "#e39a2d",
  ginger: "#dcae4c", allspice: "#8a5236", caraway: "#9a8a5a", cumin: "#a8782f", chili: "#d9381e", coriander: "#a8b56a",
  // herbs / green
  mint: "#4fc39a", sage: "#8ea887", "clary sage": "#9aa98a", rosemary: "#6c8f5e", basil: "#5f9a4a", marjoram: "#7f9a5e",
  tarragon: "#7aa060", oregano: "#7a8f4e", yarrow: "#b8b878", chamomile: "#f2d77a", juniper: "#5a7aa0", gin: "#9ec7c0",
  vodka: "#d8e8ea", tea: "#8a9a4a", "green tea": "#8fae4a", "jasmine tea": "#c8c87a", "green notes": "#6aab4f",
  "green leaves": "#5a9a3f", galbanum: "#4e8f3a", "fig leaf": "#6a9a4a", fig: "#8a6a9a", "apple leaf": "#7aab4a",
  "mandarin leaf": "#7aa24a", bamboo: "#8ab84a", moss: "#5f7f3a", oakmoss: "#5f7f3a",
  // water
  "sea notes": "#2f9fd8", "marine notes": "#2f9fd8", "water notes": "#6fc3e8", salt: "#cfdde3", "sea salt": "#cfdde3",
  kelp: "#3f7f6a", "mineral notes": "#a8b8c0", ambergris: "#c8b89a",
  // woods / resins / smoke
  cedar: "#a0522d", sandalwood: "#c9a27c", vetiver: "#6f7c4f", patchouli: "#6b4f3a", oud: "#4e342e", agarwood: "#4e342e",
  "guaiac wood": "#7a5a3e", cypress: "#4f6f4f", pine: "#3f6f4a", birch: "#b0a597", "birch tar": "#3a3030",
  cashmeran: "#c8b0a0", "cashmere wood": "#c8b0a0", mahogany: "#7a3a2a", "woody notes": "#9a7356", "dry wood": "#a08060",
  "blonde woods": "#d8b88a", akigalawood: "#8a6a4a", pepperwood: "#7a5a4a", papyrus: "#c8b88a", "iso e super": "#b8a088",
  amber: "#d4882b", amberwood: "#c07a3a", ambroxan: "#d9b98b", ambrox: "#d9b98b", labdanum: "#9a5a2a", benzoin: "#b8742a",
  incense: "#9e9e9e", frankincense: "#a8a8a0", olibanum: "#a8a8a0", myrrh: "#8a5a3a", opoponax: "#b07a3a",
  cistus: "#9a6a3a", "fir resin": "#5a7a4a", elemi: "#c8c88a", leather: "#7a4b2a", suede: "#a8846a", tobacco: "#8d5524",
  smoke: "#707070", civet: "#6a5a4a",
  // musks
  musk: "#d8d0e8", "white musk": "#ebe6f2", ambrette: "#d0c0d8", aldehydes: "#e0e8f0",
};

/** Accord fallbacks (same hues as the card tints). */
const ACCORD_COLOR: Record<string, string> = {
  citrus: "#f2c94c", aquatic: "#56b4d3", green: "#7fb069", aromatic: "#8e9bd8",
  woody: "#9a7356", smoky: "#5f5656", amber: "#d08a2e", spicy: "#c45a33",
  gourmand: "#a8714a", fruity: "#e46a8a", floral: "#eaa6c4", musky: "#c7b9da",
};

export function noteColor(note: string): string {
  const n = note.toLowerCase();
  if (NOTE_COLOR[n]) return NOTE_COLOR[n]!;
  const mix = NOTE_ACCORDS[n];
  if (mix) {
    const [top] = Object.entries(mix).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
    if (top) return ACCORD_COLOR[top[0]] ?? "#9a9a9a";
  }
  return "#9a9a9a";
}
