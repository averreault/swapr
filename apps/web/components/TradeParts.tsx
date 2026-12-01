"use client";

import { readTags, readWeighted, type CatalogEntry, type Compatibility, type TradeProposal } from "@qzips/core";
import { featureDescription, labelFor, plugin } from "@/lib/category";
import { CHART_INFO, SCORE_INFO } from "@/lib/info";
import { InfoTip } from "./InfoTip";
import { resolvedItemsOf } from "@/lib/engine";

/** Decorative per-accord tints for the card header. Identity is carried by text, never by these. */
export const TINT: Record<string, string> = {
  citrus: "#f2c94c", aquatic: "#56b4d3", green: "#7fb069", aromatic: "#8e9bd8",
  woody: "#9a7356", smoky: "#5f5656", amber: "#d08a2e", spicy: "#c45a33",
  gourmand: "#a8714a", fruity: "#e46a8a", floral: "#eaa6c4", musky: "#c7b9da",
};

export function topTags(entry: CatalogEntry, n = 3) {
  const key = plugin.viz.radarFeature;
  const v = readWeighted(entry, key);
  return Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}

export function Swatch({ entry, children }: { entry: CatalogEntry; children?: React.ReactNode }) {
  const tags = topTags(entry);
  const stops = tags.map((t, i) => `${TINT[t] ?? "#999"} ${Math.round((i / Math.max(1, tags.length - 1)) * 100)}%`);
  return (
    <div className="swatch" style={{ background: `linear-gradient(120deg, ${stops.join(", ")})` }}>
      {children}
    </div>
  );
}

/** Notes the item shares with someone's shelf vs. notes that are new to them. */
export function NoteDiff({ userId, entry, excludeItemId, compact, who = "you" }: {
  userId: string; entry: CatalogEntry; excludeItemId?: string; compact?: boolean;
  /** Whose shelf this is, for the labels: "you" or a name. */
  who?: string;
}) {
  const key = plugin.viz.tagFeature;
  if (!key) return null;
  const mineNotes = new Set(
    resolvedItemsOf(userId).filter((r) => r.item.id !== excludeItemId).flatMap((r) => readTags(r.entry, key)),
  );
  const notes = [...new Set(readTags(entry, key))];
  const shared = notes.filter((n) => mineNotes.has(n));
  const fresh = notes.filter((n) => !mineNotes.has(n));
  const newLabel = `new to ${who}`;
  const ownLabel = who === "you" ? "already own" : "already owns";
  return (
    <div>
      <div className={compact ? "note-head compact" : "row"} style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <span className="subtle">{labelFor(key)}</span>
        <span className="subtle">
          <span className="key" style={{ background: "var(--theirs-wash)", outline: "1px solid var(--theirs)" }} />{newLabel} {fresh.length}
          <span className="key" style={{ background: "var(--mine-wash)", outline: "1px solid var(--mine)", marginLeft: 10 }} />{ownLabel} {shared.length}
        </span>
      </div>
      <div className="note-chips">
        {(compact ? fresh.slice(0, 8) : fresh).map((n) => <span key={n} className="note new">{n}</span>)}
        {(compact ? shared.slice(0, Math.max(0, 8 - fresh.length)) : shared).map((n) => <span key={n} className="note shared">{n}</span>)}
      </div>
    </div>
  );
}

const pct = (x: number) => Math.round(x * 100);

const PARTS = [
  { key: "preference", label: "Preference", hint: "How likely you are to enjoy it: your ratings, similar notes and seasons, and brands you like" },
  { key: "value", label: "Value", hint: "How fair the trade is: both bottles valued from retail, resale comps, size, fill and the owners' prices" },
  { key: "discovery", label: "Discovery", hint: "How much it adds: notes and a brand you don't own yet, and seasons your shelf is missing" },
] as const;

/**
 * Trade Compatibility Score parts: each part's score and how much it counts
 * in the mode (Balanced = 40 / 35 / 25).
 */
export function CompatBars({ c }: { c: Compatibility }) {
  return (
    <div className="compat-parts">
      {PARTS.map((part) => (
        <div className="compat-part" key={part.key}>
          <span className="compat-label">{part.label} <ScoreInfo k={part.key} /></span>
          <div className="bar-track" aria-hidden><div className="bar-fill" style={{ width: `${pct(c[part.key])}%` }} /></div>
          <span className="tabular compat-val">{pct(c[part.key])}</span>
          <span className="subtle tabular compat-w">×{pct(c.weights[part.key])}%</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Secondary score chips under the compatibility breakdown. The headline is
 * always the Trade Compatibility Score.
 */
/** The ⓘ for a score chip. */
export function ScoreInfo({ k }: { k: string }) {
  const info = SCORE_INFO[k];
  if (!info) return null;
  return (
    <InfoTip label={`What is ${info.title}?`}>
      <b>{info.title}</b>
      <div>{info.body}</div>
    </InfoTip>
  );
}

/** The ⓘ for a feature row (accords, notes, seasons...). */
export function FeatureInfo({ k }: { k: string }) {
  const d = featureDescription(k);
  if (!d) return null;
  return (
    <InfoTip label={`What does ${labelFor(k)} mean?`}>
      <b>{labelFor(k)}</b>
      <div>{d}</div>
    </InfoTip>
  );
}

/** The ⓘ for a chart title. */
export function ChartInfo({ k }: { k: keyof typeof CHART_INFO }) {
  const info = CHART_INFO[k]!;
  return (
    <InfoTip label={`About the ${info.title.toLowerCase()}`} wide={info.wide}>
      <b>{info.title}</b>
      <div>{info.body}</div>
    </InfoTip>
  );
}

export function scoreChips(p: TradeProposal) {
  const s = p.me.receivesScores;
  const similarity = { key: "similarity", label: "Similarity", value: `${Math.round(s.similarity.overall * 100)}`, hint: "How close it is to your overall taste (all your bottles, weighted by how much you love them)" };
  const fresh = { key: "new", label: "Something new you'll like", value: `${Math.round(s.serendipity * 100)}`, hint: "Fits your taste without duplicating what you own" };
  const data = { key: "data", label: "Data", value: s.certaintyGrade, hint: "How much community data backs the notes and reviews (A–F)" };
  const compat = { key: "compat", label: "Trade compatibility", value: `${pct(p.me.compatibility.score)}`, hint: "Weighted Preference + Value + Discovery for the selected mode" };
  return { lead: [compat], rest: [similarity, fresh, data] };
}
