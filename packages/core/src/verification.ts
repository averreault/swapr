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
  /** Catalog entry the photos show (identify mode), if one matched. */
  catalogId?: string;
  /** 0–1: how sure the match is. */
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
