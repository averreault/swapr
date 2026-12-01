"use client";

import { commission, readTags, readWeighted, type CatalogEntry, type TradeProposal, type Valuation } from "@qzips/core";
import { labelFor, plugin } from "@/lib/category";
import { resolvedItemsOf, userName } from "@/lib/engine";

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

/** Bottle silhouette with the declared fill and the +/- tolerance band checked at inspection. */
export function BottleGauge({ fill, size, tolerance, unit }: { fill: number; size: number; tolerance: number; unit: string }) {
  const x = 6, y = 22, w = 40, h = 62;
  const level = y + h * (1 - fill);
  const band = h * tolerance;
  return (
    <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
      <svg width={52} height={90} viewBox="0 0 52 90" aria-hidden>
        <rect x={19} y={2} width={14} height={10} rx={2} fill="var(--ink-3)" />
        <rect x={16} y={12} width={20} height={10} rx={2} fill="var(--surface-2)" stroke="var(--axis)" />
        <clipPath id={`b-${fill}-${size}`}><rect x={x} y={y} width={w} height={h} rx={8} /></clipPath>
        <g clipPath={`url(#b-${fill}-${size})`}>
          <rect x={x} y={y} width={w} height={h} fill="var(--surface-2)" />
          <rect x={x} y={level} width={w} height={y + h - level} fill="var(--mine)" opacity={0.75} />
          <rect x={x} y={level - band} width={w} height={band * 2} fill="var(--mine)" opacity={0.2} />
        </g>
        <rect x={x} y={y} width={w} height={h} rx={8} fill="none" stroke="var(--axis)" />
      </svg>
      <div>
        <div style={{ fontWeight: 700, fontSize: 18 }} className="tabular">~{Math.round(fill * 100)}%</div>
        <div className="subtle">of {size} {unit} · ±{Math.round(tolerance * 100)}% checked on arrival</div>
      </div>
    </div>
  );
}

const money = (v: number) => `$${Math.round(v)}`;

/**
 * Both valuations on one scale. Overlapping ranges = fair trade; the gap
 * between estimates becomes the suggested cash top-up.
 */
export function ValueScale({ mine, theirs, cash, mineName, theirsName }: {
  mine: Valuation; theirs: Valuation; cash: number; mineName: string; theirsName: string;
}) {
  const max = Math.max(mine.high, theirs.high) * 1.1;
  const W = 340, L = 8, Rr = W - 8;
  const X = (v: number) => L + (v / max) * (Rr - L);
  const row = (v: Valuation, y: number, color: string, label: string) => (
    <g>
      <rect x={X(v.low)} y={y - 5} width={Math.max(2, X(v.high) - X(v.low))} height={10} rx={5} fill={color} opacity={0.22} />
      <line x1={X(v.estimate)} x2={X(v.estimate)} y1={y - 8} y2={y + 8} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <text x={X(v.estimate)} y={y - 12} textAnchor="middle" className="label-strong">{money(v.estimate)}</text>
      <text x={L} y={y + 22}>{label}</text>
    </g>
  );
  const fee = commission(Math.max(mine.estimate, theirs.estimate), plugin.commission);
  return (
    <div>
      <div className="viz">
        <svg viewBox={`0 0 ${W} 112`} role="img" aria-label={`You give about ${money(mine.estimate)}, you get about ${money(theirs.estimate)}`}>
          <line x1={L} x2={Rr} y1={100} y2={100} stroke="var(--axis)" />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <text key={t} x={L + t * (Rr - L)} y={111} textAnchor={t === 0 ? "start" : t === 1 ? "end" : "middle"} style={{ fontSize: 9 }}>
              {money(max * t)}
            </text>
          ))}
          {row(mine, 26, "var(--mine)", `You give · ${mineName}`)}
          {row(theirs, 68, "var(--theirs)", `You get · ${theirsName}`)}
        </svg>
      </div>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
        <span>
          {cash === 0 ? <b>Even trade</b> : cash > 0 ? <b>You add {money(cash)}</b> : <b>They add {money(-cash)}</b>}
          <span className="subtle"> · ranges overlap {overlap(mine, theirs) ? "✓" : "✗"}</span>
        </span>
        <span className="subtle">Fee {money(fee)} each</span>
      </div>
    </div>
  );
}

const overlap = (a: Valuation, b: Valuation) => a.low <= b.high && b.low <= a.high;

/** Notes the incoming item shares with your shelf vs. notes that are new to you. */
export function NoteDiff({ viewerId, entry, excludeItemId }: { viewerId: string; entry: CatalogEntry; excludeItemId?: string }) {
  const key = plugin.viz.tagFeature;
  if (!key) return null;
  const mineNotes = new Set(
    resolvedItemsOf(viewerId).filter((r) => r.item.id !== excludeItemId).flatMap((r) => readTags(r.entry, key)),
  );
  const notes = [...new Set(readTags(entry, key))];
  const shared = notes.filter((n) => mineNotes.has(n));
  const fresh = notes.filter((n) => !mineNotes.has(n));
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <span className="subtle">{labelFor(key)}</span>
        <span className="subtle">
          <span className="key" style={{ background: "var(--theirs-wash)", outline: "1px solid var(--theirs)" }} />new to you {fresh.length}
          <span className="key" style={{ background: "var(--mine-wash)", outline: "1px solid var(--mine)", marginLeft: 10 }} />already own {shared.length}
        </span>
      </div>
      <div className="note-chips">
        {fresh.map((n) => <span key={n} className="note new">{n}</span>)}
        {shared.map((n) => <span key={n} className="note shared">{n}</span>)}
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
 * Trade Compatibility Score, broken down: each part's score and how much it
 * counts in the current mode (Balanced = 40 / 35 / 25).
 */
export function CompatibilityBreakdown({ p, compact }: { p: TradeProposal; compact?: boolean }) {
  const c = p.me.compatibility;
  const them = p.them.compatibility;
  return (
    <div className="compat">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <div className="lead-score" style={{ padding: 0, background: "none" }} title="Weighted Preference + Value + Discovery for you">
          <b className="tabular">{pct(c.score)}<small>%</small></b>
          <span>Trade compatibility</span>
        </div>
        <span className="subtle tabular" title={`${userName(p.them.userId)}'s compatibility score for receiving your bottle`}>
          For {userName(p.them.userId)}: <b style={{ color: "var(--ink)" }}>{pct(them.score)}%</b>
        </span>
      </div>
      {!compact && (
        <div className="compat-parts">
          {PARTS.map((part) => (
            <div className="compat-part" key={part.key} title={part.hint}>
              <span className="compat-label">{part.label}</span>
              <div className="bar-track" aria-hidden><div className="bar-fill" style={{ width: `${pct(c[part.key])}%` }} /></div>
              <span className="tabular compat-val">{pct(c[part.key])}</span>
              <span className="subtle tabular compat-w">× {pct(c.weights[part.key])}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Secondary score chips under the compatibility breakdown. The headline is
 * always the Trade Compatibility Score.
 */
export function scoreChips(p: TradeProposal) {
  const s = p.me.receivesScores;
  const similarity = { key: "similarity", label: "Similarity", value: `${Math.round(s.similarity.overall * 100)}`, hint: "How close it is to your overall taste (all your bottles, weighted by how much you love them)" };
  const fresh = { key: "new", label: "Something new you'll like", value: `${Math.round(s.serendipity * 100)}`, hint: "Fits your taste without duplicating what you own" };
  const data = { key: "data", label: "Data", value: s.certaintyGrade, hint: "How much community data backs the notes and reviews (A–F)" };
  const compat = { key: "compat", label: "Trade compatibility", value: `${pct(p.me.compatibility.score)}`, hint: "Weighted Preference + Value + Discovery for the selected mode" };
  return { lead: [compat], rest: [similarity, fresh, data] };
}
