/**
 * Plain-language explanations for scores and charts. Category-specific
 * wording (feature and accord descriptions) comes from lib/category.
 */
import type { ReactNode } from "react";
import { plugin, wheel, words } from "./category";

const noun = plugin.viz.itemNoun;
const nouns = plugin.viz.itemNounPlural;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const labels = plugin.features.map((f) => lower(f.label));
/** "accords, notes, seasons and concentration" */
const featureList = `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
const wheelName = lower(plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0])?.label ?? "category").replace(/s$/, "");

export const SCORE_INFO: Record<string, { title: string; body: ReactNode }> = {
  trust: {
    title: "Brand trust",
    body: (
      <>
        How much the brand can be trusted, graded A (90+) to F (below 60) from its trust score (0–100). The
        score is computed from brand signals in our catalog data. A lower grade means it's worth looking a little
        more carefully at a used {noun} from that brand.
      </>
    ),
  },
  similarity: {
    title: "Similarity",
    body: (
      <>
        How close this {noun} is to your <b>overall taste</b>. It compares {featureList} against all your{" "}
        {nouns}, weighted by how much you like each one.
        <div className="info-scale"><span>0 = nothing like your {words.shelf}</span><span>100 = right in your wheelhouse</span></div>
      </>
    ),
  },
  new: {
    title: "Something new you'll like",
    body: (
      <>
        High when it fits what you like <b>without copying</b> something you already own. A near-clone of your{" "}
        {noun} scores low, and so does something completely foreign to your taste. Filling a gap in your
        collection (like a missing {wheelName}) adds a bonus.
      </>
    ),
  },
};

export const CHART_INFO: Record<string, { title: string; body: ReactNode; wide?: boolean }> = {
  map: {
    title: words.map,
    body: (
      <>
        Every {noun} in the catalog, placed so that <b>nearby means similar</b>. The edge labels say what each
        direction means. Blue dots are your {words.shelf} and the shaded halo is your "taste territory". The arrow goes
        from what you give to what you get: a long arrow is a real change of style.
      </>
    ),
  },
  seasons: wheel.info,
  value: {
    title: "Value",
    body: (
      <>
        Each {noun} is valued from {words.valueBasis}, shown as a range (the margin of error). If the
        ranges overlap, it's a fair swap. Otherwise we suggest a cash top-up to even it out.
      </>
    ),
  },
  breakdown: {
    title: "Compared with your taste",
    body: (
      <>
        Similarity broken down by ingredient. Each bar is how closely this {noun} matches your overall taste on
        that one aspect. Hover the ⓘ on a row for what it measures.
      </>
    ),
  },
};
