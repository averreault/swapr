"use client";

import type { CatalogEntry } from "@qzips/core";
import { ui } from "@/lib/category";

/**
 * Generated picture of an item, drawn by the active category (a perfume
 * bottle, a wine bottle...). `count` > 1 marks a multi-item lot.
 */
export function BottleArt(props: { entry: CatalogEntry; fill?: number; size?: number; count?: number }) {
  const Art = ui.Art;
  return <Art {...props} />;
}
