/**
 * The ONLY file in the web app that knows which product category is active.
 * To launch a new category, add a package exposing the same shape
 * (plugin + data loader + labels) and swap the import here.
 */
import {
  ACCORD_LABELS,
  fragrancePlugin,
  loadSeed,
  personaTagline,
} from "@qzips/category-fragrance";

export const plugin = fragrancePlugin;
export const loadData = loadSeed;
export const tagline = personaTagline;

const CATEGORY_LABELS: Record<string, Record<string, string>> = {
  accords: ACCORD_LABELS,
  seasons: { spring: "Spring", summer: "Summer", fall: "Fall", winter: "Winter" },
  gender: { masculine: "Masculine", feminine: "Feminine" },
};

/** "accords:musky" -> "Musky / Powdery", "seasons:summer" -> "Summer". */
export function labelFor(featureKey: string, category?: string): string {
  if (!category) {
    const spec = plugin.features.find((f) => f.key === featureKey);
    return spec?.label ?? featureKey;
  }
  return CATEGORY_LABELS[featureKey]?.[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

export function labelDim(dim: string): string {
  const [key, cat] = dim.split(":");
  return labelFor(key!, cat);
}

/** Short descriptor line under an item name. */
export function itemSubtitle(meta: Readonly<Record<string, string | number>> | undefined): string {
  if (!meta) return "";
  return [meta.concentration, meta.gender, meta.tier].filter(Boolean).join(" · ");
}
