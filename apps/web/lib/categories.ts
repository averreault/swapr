/**
 * Which product categories the app can run, and which one is active.
 *
 * This file is deliberately tiny (no category code), so the logo switcher, the
 * theme script and the server routes can use it without loading a catalog.
 *
 * The active category lives in this browser (localStorage) and is read once,
 * when the app's modules first load. Switching saves the choice and reloads, so
 * every module (engine, charts, copy) starts cleanly in the new category.
 */
export const CATEGORIES = [
  { id: "fragrance", word: "scent", tagline: "Partly used fragrance bottles" },
  { id: "wine", word: "wine", tagline: "Sealed bottles from your cellar" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const DEFAULT_CATEGORY: CategoryId = "fragrance";
export const CATEGORY_KEY = "swapr:category";

export const isCategoryId = (v: unknown): v is CategoryId => CATEGORIES.some((c) => c.id === v);

/** The category this browser chose (the default on the server). */
export function readActiveCategory(): CategoryId {
  if (typeof window === "undefined") return DEFAULT_CATEGORY;
  try {
    const v = window.localStorage.getItem(CATEGORY_KEY);
    return isCategoryId(v) ? v : DEFAULT_CATEGORY;
  } catch {
    return DEFAULT_CATEGORY;
  }
}

/** Save the choice and restart the app in that category, on Discover. */
export function switchCategory(id: CategoryId) {
  try {
    window.localStorage.setItem(CATEGORY_KEY, id);
  } catch {
    // Storage blocked: the switch can't stick, so don't reload into the old one.
    return;
  }
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT === "1") {
    // Hosted static build: no "/" to go to, so reload this page on Discover.
    history.replaceState(null, "", window.location.pathname + window.location.search);
    window.location.reload();
  } else window.location.assign("/");
}

/**
 * Inline script for <head>: tags <html data-category> before first paint, so
 * the wine theme doesn't flash orange.
 */
export const THEME_SCRIPT = `try{var c=localStorage.getItem(${JSON.stringify(CATEGORY_KEY)});document.documentElement.dataset.category=${JSON.stringify(
  CATEGORIES.map((c) => c.id),
)}.indexOf(c)>=0?c:${JSON.stringify(DEFAULT_CATEGORY)}}catch(e){}`;
