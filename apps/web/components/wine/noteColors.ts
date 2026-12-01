/**
 * A color for each tasting note, so chips read at a glance: cassis is
 * purple-black, lemon is yellow, tobacco is brown. Notes not listed fall back
 * to the color of their main flavor family. The name is always shown.
 */
import { NOTE_FLAVORS } from "@qzips/category-wine";

/** Decorative per-family tints (card headers, chips). */
export const FLAVOR_TINT: Record<string, string> = {
  citrus: "#f2c94c", orchard: "#b9cf5a", tropical: "#f5a623", floral: "#d9a3c9",
  "red-fruit": "#d23a4f", "black-fruit": "#4b1f3f", "dried-fruit": "#a86a3a", spice: "#b5542a",
  oak: "#b08850", earth: "#6b4f3a", herbal: "#6f9a5a", mineral: "#9aa6ae",
};

const NOTE_COLOR: Record<string, string> = {
  lemon: "#f2d43d", lime: "#7cbf3a", grapefruit: "#f2846b", "orange peel": "#f7941d", "lemon curd": "#f3dc6b", marmalade: "#e9852a",
  "green apple": "#8cc63f", apple: "#d9b44a", "red apple": "#e0533f", pear: "#c3cf55", quince: "#e8c94a", peach: "#f6a96b",
  "white peach": "#f7cfae", apricot: "#f39c4a", pineapple: "#f2c12e", mango: "#f59f1f", "passion fruit": "#9b59b6", lychee: "#f0b8c8",
  melon: "#a8d88e", banana: "#f2dc5d", watermelon: "#f06d7f", gooseberry: "#a9c56a",
  "white flowers": "#efe8d2", honeysuckle: "#f1df8f", "orange blossom": "#f8d9a8", violet: "#7e57c2", rose: "#e1477a", lavender: "#9b8ad6",
  "red cherry": "#d32f4a", "sour cherry": "#c2273f", raspberry: "#d63a6b", strawberry: "#e8475f", cranberry: "#b3203d", pomegranate: "#b8233b",
  blackcurrant: "#3e1f4f", blackberry: "#4b2252", "black cherry": "#5a1426", plum: "#6b2d5c", blueberry: "#4a5fa8", mulberry: "#5b2a4e",
  raisin: "#5b3a2a", fig: "#7a5a8a", prune: "#4a2a2a", "dried cherry": "#8a2a2a", honey: "#e3a01f", marzipan: "#e6d3a8",
  "black pepper": "#4a4a4a", "white pepper": "#cfc8b8", licorice: "#2d2424", "baking spice": "#a0603a", cinnamon: "#b5542a", clove: "#6b3a2a", saffron: "#e39a2d",
  oak: "#a27c50", vanilla: "#e9d3a0", toast: "#b8864e", cedar: "#a0522d", smoke: "#707070", coconut: "#e9dcc5", mocha: "#6a4530",
  chocolate: "#5d3a1a", caramel: "#c47a2c", butter: "#f3df8a", cream: "#f4ead2", brioche: "#d9a85e", biscuit: "#d6b07a", almond: "#e2c9a3", hazelnut: "#a0703c",
  leather: "#7a4b2a", tobacco: "#8d5524", "forest floor": "#5a4a2e", mushroom: "#9a8a72", earth: "#7a5a3a", game: "#6a3a2a", tar: "#2e2a2a",
  "cut grass": "#6aab4f", herbs: "#6f9a5a", garrigue: "#7f8f5a", mint: "#4fc39a", olive: "#6b7a3a",
  "wet stone": "#a8b0b4", chalk: "#e6e6e0", flint: "#8a8f94", slate: "#5d6a75", "oyster shell": "#cfd6d8", saline: "#bfdde3", graphite: "#555b61", petrol: "#c9b46a",
};

export function noteColor(note: string): string {
  const n = note.toLowerCase();
  if (NOTE_COLOR[n]) return NOTE_COLOR[n]!;
  const mix = NOTE_FLAVORS[n];
  if (mix) {
    const [top] = Object.entries(mix).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
    if (top) return FLAVOR_TINT[top[0]] ?? "#9a9a9a";
  }
  return "#9a9a9a";
}
