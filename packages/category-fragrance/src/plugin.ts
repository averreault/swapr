import type { CategoryPlugin } from "@qzips/core";
import { ACCORDS, ACCORD_LABELS } from "./accords";

export const SEASONS = ["spring", "summer", "fall", "winter"] as const;
const TIER_EXPLORATION: Record<string, number> = {
  niche: 1,
  indie: 0.8,
  designer: 0.2,
  celebrity: 0.1,
  clone: 0.1,
};

export const CONCENTRATION_LEVEL = { EDT: 1, EDP: 2, Parfum: 3, Extrait: 4 } as const;

export const fragrancePlugin: CategoryPlugin = {
  id: "fragrance",
  displayName: "Fragrance",
  features: [
    {
      kind: "weighted-set", key: "accords", label: "Accords", vocabulary: ACCORDS, weight: 3,
      description: "Scent families like woody, citrus or gourmand, worked out from the notes. Base notes count most because they last longest. This is the biggest factor in similarity.",
    },
    {
      kind: "tags", key: "notes", label: "Notes", groups: ["top", "middle", "base"], weight: 1.5,
      description: "The individual ingredients (bergamot, vanilla, cedar…) across the top, heart and base. Measured as the share of this bottle's notes you already have in bottles you like.",
    },
    {
      kind: "distribution", key: "seasons", label: "Seasons", categories: SEASONS, cyclic: true, weight: 2,
      description: "When the community says it's best worn: spring, summer, fall or winter. Bright scents lean summer; warm, heavy ones lean winter.",
    },
    // masculine/feminine lean: men = {1,0}, women = {0,1}, unisex = {.5,.5}
    {
      kind: "distribution", key: "gender", label: "Gender lean", categories: ["masculine", "feminine"], weight: 0.5,
      description: "How it's marketed: men's, women's or unisex. It counts for little, since anyone can wear anything.",
    },
    {
      kind: "scalar", key: "intensity", label: "Concentration", min: 1, max: 4, weight: 0.5,
      description: "Strength, from EDT to EDP to Parfum to Extrait. Higher concentrations last longer and project more.",
    },
  ],
  valuation: {
    unit: "ml",
    noCompDiscount: 0.35,
    fillUncertainty: 0.05,
    minMargin: 0.1,
    ownerPriceWeight: 0.25,
    sizeElasticity: 0.15,
  },
  commission: { flatFeeThreshold: 60, flatFee: 6, percent: 0.1 },
  viz: {
    radarFeature: "accords",
    wheelFeatures: ["seasons"],
    tagFeature: "notes",
    itemNoun: "bottle",
    itemNounPlural: "bottles",
  },
  // Discovery mode: "explore niche houses". Tier comes from the brands table.
  explorationBoost: (entry) => TIER_EXPLORATION[String(entry.meta?.tier)] ?? 0.2,
  describeGap: (featureKey, category) => {
    if (featureKey === "seasons") return `Nothing great for ${category}`;
    if (featureKey === "accords") return `No ${ACCORD_LABELS[category as keyof typeof ACCORD_LABELS] ?? category} scents`;
    return `Light on ${category}`;
  },
};
