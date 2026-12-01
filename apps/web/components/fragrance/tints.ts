import { readWeighted, type CatalogEntry } from "@qzips/core";

/** Decorative per-accord tints for card headers and liquid. Identity is carried by text, never by these. */
export const ACCORD_TINT: Record<string, string> = {
  citrus: "#f2c94c", aquatic: "#56b4d3", green: "#7fb069", aromatic: "#8e9bd8",
  woody: "#9a7356", smoky: "#5f5656", amber: "#d08a2e", spicy: "#c45a33",
  gourmand: "#a8714a", fruity: "#e46a8a", floral: "#eaa6c4", musky: "#c7b9da",
};

/** The strongest accords of a fragrance. */
export function topAccords(entry: CatalogEntry, n = 3) {
  return Object.entries(readWeighted(entry, "accords")).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}
