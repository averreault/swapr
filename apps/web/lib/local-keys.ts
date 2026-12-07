/**
 * localStorage keys the app uses in browser mode, per category, in one place
 * so "Reset demo data" can clear all of them. Fragrance keeps the original
 * names so existing demo data survives.
 */
import { ui } from "./category";

const key = (name: string) => (ui.id === "fragrance" ? `swapr:${name}` : `swapr:${ui.id}:${name}`);

export const LOCAL_KEYS = {
  state: key("v1"),
  checks: key("checks"),
  reviews: key("reviews"),
  requests: key("requests"),
  prefs: key("prefs"),
} as const;
