/**
 * Catalogs for the API routes (server only), loaded once per category.
 */
import type { CatalogEntry } from "@qzips/core";
import { loadSeed as loadFragrance } from "@qzips/category-fragrance";
import { loadSeed as loadWine } from "@qzips/category-wine";
import type { CategoryId } from "./categories";

const catalogs: Partial<Record<CategoryId, Map<string, CatalogEntry>>> = {};

export function catalogFor(id: CategoryId): Map<string, CatalogEntry> {
  return (catalogs[id] ??= (id === "wine" ? loadWine() : loadFragrance()).catalog);
}

export const entryTitle = (e: CatalogEntry) => `${e.brand} — ${e.name}`;
