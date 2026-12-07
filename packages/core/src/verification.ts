/**
 * Verification: checking that an item is what its listing says.
 *
 * Two checks, both advisory. A person always makes the call:
 * - A photo check (machine vision) reads the label, looks for signs of a fake
 *   and estimates how much is left. Sellers get one when they list an item,
 *   and the hub runs one again on arrival.
 * - A scale reading at the hub: gross weight minus the empty item's weight,
 *   divided by the liquid's density, gives what's actually inside.
 *
 * The engine doesn't know who produced a PhotoCheck (the web app asks Claude);
 * it only combines the evidence into a recommendation for the inspector.
 */
import type { ValuationParams } from "./types";
import { fillWithinTolerance } from "./valuation";

export type Authenticity = "no-concerns" | "concerns" | "cannot-tell";
export type FlagSeverity = "info" | "warning" | "serious";

export interface CheckFlag {
  issue: string;
  severity: FlagSeverity;
}

/** What a photo check found. */
export interface PhotoCheck {
  /**
   * identify: the model was asked which catalog entry this is (catalogId is its answer).
   * inspect: it was told the listing and asked whether the photos match it.
   * Older saved checks have no mode.
   */
  mode?: "identify" | "inspect";
  /** Catalog entry the photos show (identify mode), if one matched. */
  catalogId?: string;
  /** 0–1: how sure the match is (identify), or that the photos show the listed item (inspect). */
  matchConfidence?: number;
  /** Text legible on the label, verbatim. */
  labelText: string;
  batchCode?: string;
  /** Size seen on the label or estimated (ml, or number of bottles). */
  sizeEstimate?: number;
  /** 0–1 share left (fragrance) or condition (wine). */
  fillEstimate?: number;
  fillReasoning: string;
  authenticity: Authenticity;
  flags: CheckFlag[];
  /** What the photos didn't show well, e.g. "fill line hidden by the label". */
  photoIssues: string[];
  /** ISO time the check ran. */
  checkedAt: string;
}

/** A hub scale reading. */
export interface ScaleReading {
  grossG: number;
  /** Weight of the same bottle empty (from reference data or a reference bottle). */
  emptyG: number;
  /** g per ml of the liquid. */
  density: number;
}

/** Liquid left from a scale reading: ml and share of the bottle's size. */
export function fillFromWeight(r: ScaleReading, sizeMl: number): { ml: number; fill: number } | null {
  if (!(r.grossG > 0) || !(r.emptyG > 0) || !(r.density > 0) || !(sizeMl > 0)) return null;
  const ml = Math.max(0, (r.grossG - r.emptyG) / r.density);
  return { ml, fill: Math.min(1, ml / sizeMl) };
}

export type ListingVerdict = "verified" | "needs-review";

export interface ListingVerification {
  verdict: ListingVerdict;
  /** Why it can't be verified (empty when verified), most important first. */
  reasons: string[];
  /** Notes that don't block verification, e.g. "photos suggest more is left". */
  notes: string[];
  itemOk: boolean;
  amountOk: boolean;
}

export interface VerifyListingOptions {
  /** Lowest match confidence that counts as the right item. Default 0.8. */
  minConfidence?: number;
  /**
   * Compare the size read from the photos with the listed size (fragrance:
   * the label says 100 ml). Off when photos can't show the whole size (a lot
   * of wine bottles).
   */
  checkSize?: boolean;
  /** Allowed size difference as a share of the listed size. Default 0.1. */
  sizeTolerance?: number;
  /** What the fill number is called in reasons: "fill" (default), "condition". */
  fillWord?: string;
}

/**
 * Can a seller's photo check verify their listing on its own: the right item
 * with (at least) the amount they listed? Strict on purpose: anything the
 * photos don't clearly show goes to a person on our team instead.
 */
export function verifyListing(
  listing: { catalogId: string; size: number; fill: number },
  check: PhotoCheck | undefined,
  params: ValuationParams,
  opts: VerifyListingOptions = {},
): ListingVerification {
  if (!check) return { verdict: "needs-review", reasons: ["No photo check"], notes: [], itemOk: false, amountOk: false };
  const minConfidence = opts.minConfidence ?? 0.8;
  const reasons: string[] = [];
  const notes: string[] = [];
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  // The right item.
  let itemOk = true;
  const confidence = check.matchConfidence ?? 0;
  if (check.mode !== "inspect" && check.catalogId === undefined) {
    itemOk = false;
    reasons.push("The photos didn't show which one it is clearly enough");
  } else if (check.mode !== "inspect" && check.catalogId !== listing.catalogId) {
    itemOk = false;
    reasons.push("You chose a different one than the photos show");
  } else if (confidence < minConfidence) {
    itemOk = false;
    reasons.push(`Not sure the photos show this exact one (${pct(confidence)} match)`);
  }
  const serious = check.flags.filter((f) => f.severity === "serious");
  const warnings = check.flags.filter((f) => f.severity === "warning");
  if (serious.length) {
    itemOk = false;
    reasons.unshift(...serious.map((f) => f.issue));
  }
  if (check.authenticity === "concerns" && !serious.length) {
    itemOk = false;
    reasons.push("Possible signs it isn't genuine");
  } else if (check.authenticity === "cannot-tell") {
    itemOk = false;
    reasons.push("The photos weren't clear enough to judge whether it's genuine");
  }
  if (warnings.length) {
    itemOk = false;
    reasons.push(...warnings.map((f) => f.issue));
  }

  // The right amount. Photos are rougher than a scale: twice the tolerance.
  let amountOk = true;
  const fillWord = opts.fillWord ?? "fill";
  if (opts.checkSize && check.sizeEstimate !== undefined && listing.size > 0) {
    const tol = opts.sizeTolerance ?? 0.1;
    if (Math.abs(check.sizeEstimate - listing.size) > listing.size * tol) {
      amountOk = false;
      reasons.push(`The label shows ${check.sizeEstimate}, listed as ${listing.size}`);
    }
  }
  if (check.fillEstimate === undefined) {
    amountOk = false;
    reasons.push(`The photos didn't show the ${fillWord}`);
  } else {
    const p = { ...params, fillUncertainty: params.fillUncertainty * 2 };
    if (!fillWithinTolerance(listing.fill, check.fillEstimate, p)) {
      amountOk = false;
      reasons.push(`The photos show a ${fillWord} of about ${pct(check.fillEstimate)}, listed at ${pct(listing.fill)}`);
    } else if (check.fillEstimate > listing.fill + p.fillUncertainty) {
      notes.push(`The photos suggest a higher ${fillWord} (about ${pct(check.fillEstimate)}) than you listed (${pct(listing.fill)})`);
    }
  }

  return { verdict: itemOk && amountOk ? "verified" : "needs-review", reasons, notes, itemOk, amountOk };
}

export type Recommendation = "pass" | "fail" | "look-closer";

export interface InspectionAssessment {
  recommendation: Recommendation;
  /** Why, one short line each, most important first. */
  reasons: string[];
  /** Fill the hub measured (scale beats photo when both exist). */
  measuredFill?: number;
  measuredBy?: "scale" | "photo";
  fillOk?: boolean;
}

/**
 * Combine the hub's evidence into a recommendation. A serious flag or a
 * measured fill below the declared one (beyond the measurement tolerance)
 * recommends fail; anything uncertain recommends a closer look.
 */
export function assessInspection(
  declaredFill: number,
  evidence: { photo?: PhotoCheck; scaleFill?: number },
  params: ValuationParams,
): InspectionAssessment {
  const reasons: string[] = [];
  let fail = false;
  let unsure = false;

  const { photo, scaleFill } = evidence;
  const measuredBy = scaleFill !== undefined ? "scale" : photo?.fillEstimate !== undefined ? "photo" : undefined;
  const measuredFill = scaleFill ?? photo?.fillEstimate;
  let fillOk: boolean | undefined;
  if (measuredFill !== undefined) {
    // A photo estimate is rougher than a scale: allow twice the tolerance.
    const p = measuredBy === "photo" ? { ...params, fillUncertainty: params.fillUncertainty * 2 } : params;
    fillOk = fillWithinTolerance(declaredFill, measuredFill, p);
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    if (!fillOk) {
      reasons.push(`${measuredBy === "scale" ? "Scale" : "Photo"} shows ${pct(measuredFill)}, listed at ${pct(declaredFill)}`);
      if (measuredBy === "scale") fail = true;
      else unsure = true;
    } else {
      reasons.push(`${measuredBy === "scale" ? "Scale" : "Photo"} shows ${pct(measuredFill)}, listed at ${pct(declaredFill)}: within tolerance`);
    }
  } else {
    unsure = true;
    reasons.push("No fill measurement yet");
  }

  if (photo) {
    const serious = photo.flags.filter((f) => f.severity === "serious");
    const warnings = photo.flags.filter((f) => f.severity === "warning");
    if (serious.length) {
      fail = true;
      reasons.unshift(...serious.map((f) => f.issue));
    }
    if (warnings.length) {
      unsure = true;
      reasons.push(...warnings.map((f) => f.issue));
    }
    if (photo.authenticity === "concerns" && !serious.length) unsure = true;
    if (photo.authenticity === "cannot-tell") {
      unsure = true;
      reasons.push("Photos weren't clear enough to judge authenticity");
    }
  } else {
    unsure = true;
    reasons.push("No photo check yet");
  }

  return {
    recommendation: fail ? "fail" : unsure ? "look-closer" : "pass",
    reasons,
    measuredFill,
    measuredBy,
    fillOk,
  };
}
