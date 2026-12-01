/**
 * Plain-language explanations for scores and charts. Category-specific
 * wording (feature and accord descriptions) comes from lib/category.
 */
import type { ReactNode } from "react";
import { plugin } from "./category";

const noun = plugin.viz.itemNoun;
const nouns = plugin.viz.itemNounPlural;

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
        How close this {noun} is to your <b>overall taste</b>. It compares accords, notes, seasons, gender
        lean and concentration against all your {nouns}, weighted by how much you like each one.
        <div className="info-scale"><span>0 = nothing like your shelf</span><span>100 = right in your wheelhouse</span></div>
      </>
    ),
  },
  new: {
    title: "Something new you'll like",
    body: (
      <>
        High when it fits what you like <b>without copying</b> something you already own. A near-clone of your{" "}
        {noun} scores low, and so does something completely foreign to your taste. Filling a gap in your
        collection (like a missing season) adds a bonus.
      </>
    ),
  },
};

export const CHART_INFO: Record<string, { title: string; body: ReactNode; wide?: boolean }> = {
  map: {
    title: "Scent map",
    body: (
      <>
        Every {noun} in the catalog, placed so that <b>nearby means similar</b>. The edge labels say what each
        direction means. Blue dots are your shelf and the shaded halo is your "taste territory". The arrow goes
        from what you give to what you get: a long arrow is a real change of style.
      </>
    ),
  },
  seasons: {
    title: "Seasons",
    body: (
      <>
        When people say this is best worn: green for spring, yellow for summer, orange for fall and light blue for
        winter. A bigger wedge means a bigger share of the votes. When there's a dark outline, it shows the
        comparison (for example your shelf), and a season marked <b>gap</b> is one your shelf is short on.
      </>
    ),
  },
  value: {
    title: "Value",
    body: (
      <>
        Each {noun} is valued from resale prices × how full it is, shown as a range (the margin of error). If the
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
