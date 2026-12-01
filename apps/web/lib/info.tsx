/**
 * Plain-language explanations for scores and charts. Category-specific
 * wording (feature and accord descriptions) comes from lib/category.
 */
import type { ReactNode } from "react";
import { plugin } from "./category";

const noun = plugin.viz.itemNoun;
const nouns = plugin.viz.itemNounPlural;

export const SCORE_INFO: Record<string, { title: string; body: ReactNode }> = {
  compat: {
    title: "Trade compatibility",
    body: (
      <>
        How good this trade is overall, from three parts: <b>Preference</b> (will you enjoy it), <b>Value</b>{" "}
        (is it fair) and <b>Discovery</b> (does it add something new). Your mode sets the mix: Familiar
        55 / 35 / 10, Balanced 40 / 35 / 25, Discovery 25 / 35 / 40. Value always counts 35%, so fairness never
        drops out. Each side of the trade gets its own score.
      </>
    ),
  },
  preference: {
    title: "Preference",
    body: (
      <>
        How likely you are to enjoy it: how close it is to the {nouns} you rate highly, shared notes and
        seasons, and brands you already like.
      </>
    ),
  },
  value: {
    title: "Value",
    body: (
      <>
        How fair the trade is. Both {nouns} are valued from retail price, resale comps, size, fill level and the
        owners' asking prices. Closer values score higher; a cash top-up can close the gap.
      </>
    ),
  },
  discovery: {
    title: "Discovery",
    body: (
      <>
        How much it adds to your shelf: notes and a brand you don't own yet, and seasons your collection is
        missing.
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
  match: {
    title: "Match",
    body: (
      <>
        The overall score for your current mode. <b>Familiar</b> favors similarity and well-reviewed {nouns}.{" "}
        <b>Balanced</b> mixes taste fit with variety. <b>Discovery</b> favors new profiles and niche houses.
      </>
    ),
  },
  data: {
    title: "Data grade",
    body: (
      <>
        How much community data backs this entry, from the number of reviews plus the brand's trust score.{" "}
        <b>A</b> means lots of reliable data; <b>F</b> means the notes and ratings are thin, so treat them as a
        rough guide.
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
    title: "Season coverage",
    body: (
      <>
        Blue wedges show how your shelf covers each season, and the orange outline shows this {noun}. Bigger
        wedge = more of your collection suits that season. A season marked <b>gap</b> is one you're short on.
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
