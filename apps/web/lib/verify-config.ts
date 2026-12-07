/**
 * What the photo check and the hub inspection need to know about each
 * category. Plain data (no category code), so both the API route and the
 * screens can use it.
 */
import type { CategoryId } from "./categories";

export interface VerifyConfig {
  /** Category knowledge for the vision model: what to read, what fakes look like, how to judge the amount. */
  guide: string;
  /** What the fill number means here, for the prompt: "share of liquid left", "condition". */
  fillMeaning: string;
  /** Unit of `size`, for the prompt. */
  sizeUnit: string;
  /**
   * How a scan checks the listed size: "label" = the label shows it (a 100 ml
   * bottle); "count" = every item of a lot must be in the photos (wine).
   */
  sizeCheck: "label" | "count";
  /** What the fill number is called in plain words. */
  fillWord: string;
  /** Labels for "request a new item" when it isn't in the catalog. */
  request: { brand: string; name: string; detail: string; detailHint: string };
  /** Photo tips shown before someone takes the photos. */
  photoTips: string[];
  /**
   * Hub scale, when weighing tells you how much is left. Sealed wine is
   * checked by eye (fill level, cork, label), so it has none.
   */
  scale?: {
    /** g per ml of the liquid. */
    density: number;
    densityNote: string;
  };
}

export const VERIFY_CONFIG: Record<CategoryId, VerifyConfig> = {
  fragrance: {
    guide: [
      "The items are partly used perfume bottles.",
      "Read the brand, fragrance name, concentration (EDT, EDP, parfum, extrait) and size from the bottle or box, and any batch code (usually engraved or printed on the base or the box).",
      "Common signs of a counterfeit: misspelled or badly kerned text, a logo or font that differs from the brand's, a cheap or crooked atomizer or collar, a cap that doesn't fit, glass seams or bubbles where the real bottle has none, a juice color that's wrong for the fragrance, a missing or sticker-only batch code, cellophane that's loose or badly folded.",
      "Estimate the fill as the share of the bottle's capacity still holding liquid: find the liquid line against the bottle's shape (shoulders and the base hold less or more than a straight wall would). The dip tube and thick glass base can mislead.",
    ].join(" "),
    fillMeaning: "share of the bottle's capacity still filled with liquid (1 = full)",
    sizeUnit: "ml",
    sizeCheck: "label",
    request: { brand: "Brand", name: "Fragrance name", detail: "Concentration", detailHint: "e.g. EDP, EDT, Parfum" },
    fillWord: "fill",
    photoTips: [
      "Front of the bottle, straight on, label readable",
      "The base or box with the batch code",
      "Side view at eye level so the liquid line shows",
    ],
    // Most eaux de parfum are ~75–85% ethanol; their density lands near 0.87 g/ml.
    scale: { density: 0.87, densityNote: "Perfume (mostly ethanol) weighs about 0.87 g per ml" },
  },
  wine: {
    guide: [
      "The items are sealed wine bottles from private cellars, traded as lots of one wine and vintage.",
      "Read the producer, wine name, vintage, appellation and bottle size from the label, and any lot number.",
      "Common signs of a counterfeit or a problem bottle: a label that looks newer than the vintage, wrong fonts or misspellings, a reprinted or photocopied look, a capsule that has been cut or replaced, a cork pushed up, seepage or sticky residue, a vintage on the cork that differs from the label.",
      "Condition is how good the bottle is for its age: 1 = pristine (fill into the neck, clean capsule, perfect label); lower for a low fill level (ullage), seepage, a damaged capsule, or a stained or torn label.",
    ].join(" "),
    fillMeaning: "condition of the bottle for its age (1 = pristine)",
    sizeUnit: "bottles in the photos",
    sizeCheck: "count",
    request: { brand: "Producer", name: "Wine", detail: "Vintage", detailHint: "e.g. 2016" },
    fillWord: "condition",
    photoTips: [
      "Front label, straight on, vintage readable",
      "The capsule and top of the cork",
      "Side view at eye level so the fill level in the neck shows",
      "Every bottle in the lot together, so they can be counted",
    ],
  },
};
