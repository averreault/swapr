"use client";

import { readTags, readWeighted, type CatalogEntry } from "@qzips/core";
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
