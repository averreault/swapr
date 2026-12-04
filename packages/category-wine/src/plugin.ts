import type { CategoryPlugin } from "@qzips/core";
import { FLAVORS, FLAVOR_LABELS } from "./flavors";

export const PAIRINGS = ["seafood", "poultry", "redmeat", "cheese", "spicy", "dessert"] as const;
export const PAIRING_LABELS: Record<(typeof PAIRINGS)[number], string> = {
  seafood: "Seafood",
  poultry: "Poultry",
  redmeat: "Red meat",
  cheese: "Cheese",
  spicy: "Spicy",
  dessert: "Dessert",
};

export const STYLES = ["red", "white", "rose", "sparkling", "dessert", "fortified"] as const;
export const STYLE_LABELS: Record<(typeof STYLES)[number], string> = {
  red: "Red",
  white: "White",
  rose: "Rosé",
  sparkling: "Sparkling",
  dessert: "Dessert",
  fortified: "Fortified",
};

const TIER_EXPLORATION: Record<string, number> = {
  natural: 1,
  boutique: 0.9,
  classic: 0.35,
  icon: 0.3,
  value: 0.1,
};

export const winePlugin: CategoryPlugin = {
  id: "wine",
  displayName: "Wine",
  features: [
    {
      kind: "weighted-set", key: "flavors", label: "Flavors", vocabulary: FLAVORS, weight: 3,
      description: "Flavor families like black fruit, citrus or oak, worked out from the tasting notes. Fruit from the grape counts most. This is the biggest factor in similarity.",
    },
    {
      kind: "tags", key: "notes", label: "Tasting notes", groups: ["primary", "secondary", "tertiary"], weight: 1.5,
      description: "The individual aromas (cassis, vanilla, leather…): primary from the grape, secondary from winemaking (oak, lees), tertiary from age. Measured as the share of this wine's notes already in wines you like.",
    },
    {
      kind: "distribution", key: "pairings", label: "Food pairing", categories: PAIRINGS, weight: 1.5,
      description: "What people drink it with: seafood, poultry, red meat, cheese, spicy food or dessert. Tannic reds lean red meat; crisp whites lean seafood; off-dry whites handle spice.",
    },
    {
      kind: "distribution", key: "style", label: "Type", categories: STYLES, weight: 1.5,
      description: "Red, white, rosé, sparkling, dessert or fortified (port). Matters a lot: few people swap a Champagne for a Barolo by accident.",
    },
    {
      kind: "scalar", key: "body", label: "Body", min: 1, max: 5, weight: 1,
      description: "How heavy it feels in the mouth, from light (Beaujolais, Prosecco) to full (Napa Cabernet, Amarone). Rises with alcohol and ripeness.",
    },
    {
      kind: "scalar", key: "tannin", label: "Tannin", min: 1, max: 5, weight: 0.75,
      description: "The drying grip from grape skins and oak, mostly in reds. High in Nebbiolo and Cabernet, low in Pinot Noir and whites. Softens with age.",
    },
    {
      kind: "scalar", key: "acidity", label: "Acidity", min: 1, max: 5, weight: 0.75,
      description: "Freshness and mouth-watering zing. High in Riesling, Chablis and Champagne. It also helps a wine age.",
    },
    {
      kind: "scalar", key: "sweetness", label: "Sweetness", min: 1, max: 5, weight: 0.75,
      description: "From bone dry (1) to off-dry (3) to lusciously sweet (5), like Sauternes or port.",
    },
  ],
  valuation: {
    unit: "btl",
    // Sealed bottles resell close to market; condition is what moves the price.
    noCompDiscount: 0.15,
    fillUncertainty: 0.03,
    minMargin: 0.08,
    ownerPriceWeight: 0.25,
    // Six bottles of the same wine are worth six times one (no bulk discount).
    sizeElasticity: 0,
  },
  commission: { flatFeeThreshold: 60, flatFee: 6, percent: 0.08 },
  viz: {
    radarFeature: "flavors",
    wheelFeatures: ["pairings"],
    tagFeature: "notes",
    itemNoun: "bottle",
    itemNounPlural: "bottles",
  },
  // Discovery mode: "explore small growers and natural wine".
  explorationBoost: (entry) => TIER_EXPLORATION[String(entry.meta?.tier)] ?? 0.3,
  describeGap: (featureKey, category) => {
    if (featureKey === "pairings") return `Nothing for ${category}`;
    if (featureKey === "flavors") return `No ${FLAVOR_LABELS[category as keyof typeof FLAVOR_LABELS] ?? category} wines`;
    return `Light on ${category}`;
  },
};
