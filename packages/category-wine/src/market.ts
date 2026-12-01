/**
 * Wine is the rare category where a used item can be worth MORE than retail:
 * a sealed bottle of a wine built to age gains value until it peaks, then
 * slowly loses it. Everyday wines only lose value once they're past their
 * window. This module holds that rule, plus the drinking-window status.
 */
import type { WineryTier } from "./rows";

/** The demo's "today" (prices and ages are computed against it). */
export const CURRENT_YEAR = 2026;

/** Yearly appreciation while a wine is still improving, by producer tier. */
export const APPRECIATION: Record<WineryTier, number> = {
  icon: 0.05,
  classic: 0.035,
  boutique: 0.03,
  natural: 0.01,
  value: 0,
};

export interface WindowInput {
  vintage: number;
  drink_from: number;
  drink_to: number;
}

export type WindowStatus = "hold" | "ready" | "peak" | "late" | "past";

export interface DrinkingWindow {
  from: number;
  to: number;
  status: WindowStatus;
  label: string;
  /** 0..1, where today sits between vintage and the end of the window. */
  progress: number;
}

export function wineAge(vintage: number, year = CURRENT_YEAR) {
  return Math.max(0, year - vintage);
}

export function drinkingWindow(w: WindowInput, year = CURRENT_YEAR): DrinkingWindow {
  const { drink_from: from, drink_to: to } = w;
  const span = Math.max(1, to - from);
  let status: WindowStatus;
  let label: string;
  if (year < from) {
    status = "hold";
    label = `Hold until ${from}`;
  } else if (year > to) {
    status = "past";
    label = `Past its peak (best by ${to})`;
  } else if (year >= to - Math.max(1, Math.round(span * 0.15))) {
    status = "late";
    label = `Drink soon (best by ${to})`;
  } else if (year >= from + span * 0.25) {
    status = "peak";
    label = `At its peak · drink now–${to}`;
  } else {
    status = "ready";
    label = `Ready now · keeps until ${to}`;
  }
  const progress = Math.max(0, Math.min(1, (year - w.vintage) / Math.max(1, to - w.vintage)));
  return { from, to, status, label, progress };
}

/**
 * Today's market price per bottle (SYNTHETIC for the demo: there's no auction
 * feed yet). Release price, grown by the tier's appreciation for every year
 * the wine is still improving, then discounted 8% a year once it's past its
 * window. Value wines also lose a little each year they sit around.
 */
export function marketPrice(w: WindowInput & { release_price: number }, tier: WineryTier, year = CURRENT_YEAR): number {
  const age = wineAge(w.vintage, year);
  const improving = Math.min(age, Math.max(0, w.drink_to - w.vintage));
  let factor = Math.pow(1 + APPRECIATION[tier], improving);
  if (tier === "value") factor *= Math.pow(0.95, Math.max(0, age - 2));
  if (year > w.drink_to) factor *= Math.pow(0.92, year - w.drink_to);
  return Math.round(w.release_price * factor * 100) / 100;
}
