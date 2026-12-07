import { clamp01 } from "./features";
import type {
  CatalogEntry,
  CommissionParams,
  OwnedItem,
  PriceComp,
  ValuationParams,
} from "./types";

export interface Valuation {
  /** Point estimate in currency. */
  estimate: number;
  low: number;
  high: number;
  /** Relative half-width of the range, e.g. 0.18 = +/-18%. */
  margin: number;
  /** Per-unit market price used (before fill). */
  pricePerUnit: number;
  basis: "comps" | "retail-fallback";
  compCount: number;
  /** 0..1, how much to trust the estimate. */
  confidence: number;
  /** Where the owner's own price sits relative to the range, if given. */
  ownerPrice?: { value: number; position: "below" | "within" | "above" };
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

/**
 * Value a used item: market price per unit x remaining units, with a margin
 * that widens with sparse comps and the uncertainty of the fill estimate.
 *
 * Rule-based on purpose (module 2 is a RULE block in the business logic): it
 * must be explainable to both sides of a trade.
 */
export function valueItem(
  item: Pick<OwnedItem, "size" | "fill" | "ownerPrice">,
  entry: CatalogEntry,
  comps: readonly PriceComp[],
  params: ValuationParams,
): Valuation {
  const relevant = comps.filter((c) => c.catalogId === entry.id);
  const sizeFactor = Math.pow(item.size / entry.retailSize, -params.sizeElasticity);
  const retailPerUnit = entry.retailPrice / entry.retailSize;

  let pricePerUnit: number;
  let spread: number;
  let basis: Valuation["basis"];

  if (relevant.length >= 3) {
    const sorted = relevant.map((c) => c.pricePerUnit).sort((a, b) => a - b);
    pricePerUnit = quantile(sorted, 0.5);
    const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);
    // IQR/2 relative to median approximates a 50% band; shrink with more comps.
    spread = (iqr / 2 / pricePerUnit) * Math.sqrt(5 / Math.max(5, relevant.length)) * 1.5;
    basis = "comps";
  } else {
    pricePerUnit = retailPerUnit * (1 - params.noCompDiscount);
    spread = 0.25;
    basis = "retail-fallback";
  }
  pricePerUnit *= sizeFactor;

  const units = (Number.isFinite(item.size) && item.size > 0 ? item.size : 0) * clamp01(Number.isFinite(item.fill) ? item.fill : 0);
  let estimate = pricePerUnit * units;

  const fillMargin = item.fill > 0 ? params.fillUncertainty / item.fill : 1;
  let margin = Math.max(params.minMargin, Math.hypot(spread, fillMargin));

  let ownerPrice: Valuation["ownerPrice"];
  if (item.ownerPrice !== undefined && item.ownerPrice > 0) {
    const low = estimate * (1 - margin);
    const high = estimate * (1 + margin);
    const position =
      item.ownerPrice < low ? "below" : item.ownerPrice > high ? "above" : "within";
    // The owner knows things we don't (batch, box, rarity) but has a bias, so
    // their price only nudges the estimate, and only when it's plausible.
    const w = position === "within" ? params.ownerPriceWeight : params.ownerPriceWeight / 3;
    estimate = estimate * (1 - w) + item.ownerPrice * w;
    ownerPrice = { value: item.ownerPrice, position };
  }

  const confidence = clamp01(1 - margin);
  margin = Math.round(margin * 100) / 100;
  return {
    estimate: round2(estimate),
    // A margin above 100% (a nearly empty bottle) would put the low end below $0.
    low: round2(Math.max(0, estimate * (1 - margin))),
    high: round2(estimate * (1 + margin)),
    margin,
    pricePerUnit: round2(pricePerUnit),
    basis,
    compCount: relevant.length,
    confidence,
    ownerPrice,
  };
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Flat fee for cheap items, percentage above the threshold. */
export function commission(value: number, p: CommissionParams): number {
  return value < p.flatFeeThreshold ? p.flatFee : round2(value * p.percent);
}

/**
 * Verification rule (module 7): does the measured fill match the listing
 * within the declared margin of error?
 */
export function fillWithinTolerance(
  declaredFill: number,
  measuredFill: number,
  params: ValuationParams,
): boolean {
  return measuredFill >= declaredFill - params.fillUncertainty;
}
