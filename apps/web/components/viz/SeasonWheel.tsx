"use client";

import { pct, useSvgPointer } from "./useSvgPointer";

interface Props {
  categories: readonly string[];
  labelFor: (c: string) => string;
  /** Viewer's coverage (shares summing to 1). */
  mine: Readonly<Record<string, number>>;
  /** Candidate item's distribution. */
  theirs?: Readonly<Record<string, number>>;
  /** Coverage after the trade, for the delta readout. */
  after?: Readonly<Record<string, number>>;
  /** Categories flagged as gaps in the viewer's collection. */
  gaps?: string[];
  mineLabel?: string;
  theirsLabel?: string;
  compact?: boolean;
}

const S = 320;
const C = S / 2;
const R_FULL = 112;
const R0 = 30;

/**
 * Polar-area wheel for a cyclic distribution (seasons, but works for months,
 * hours...). Blue wedges are your coverage, the orange outline is what the
 * candidate brings. Area is proportional to share, so radius uses sqrt.
 */
export function SeasonWheel({
  categories,
  labelFor,
  mine,
  theirs,
  after,
  gaps = [],
  mineLabel = "Your shelf",
  theirsLabel = "This bottle",
  compact = false,
}: Props) {
  const { ref, hover, setHover, toView, toPct } = useSvgPointer(S, S);
  // Compact: smaller wheel inside the same viewBox, so big labels still fit.
  const R = compact ? 92 : R_FULL;
  const n = categories.length;
  const step = (2 * Math.PI) / n;
  const start = (i: number) => -Math.PI / 2 + i * step;
  const peak = Math.max(1e-6, ...categories.map((c) => Math.max(mine[c] ?? 0, theirs?.[c] ?? 0)));
  const rad = (v: number) => R0 + Math.sqrt(v / peak) * (R - R0);

  const wedge = (i: number, r: number, gap = 0.035) => {
    const a0 = start(i) + gap;
    const a1 = start(i + 1) - gap;
    const p = (a: number, rr: number) => `${(C + Math.cos(a) * rr).toFixed(1)},${(C + Math.sin(a) * rr).toFixed(1)}`;
    return `M${p(a0, R0)} L${p(a0, r)} A${r},${r} 0 0 1 ${p(a1, r)} L${p(a1, R0)} A${R0},${R0} 0 0 0 ${p(a0, R0)} Z`;
  };

  const hoverIdx = (() => {
    if (!hover) return null;
    const dx = hover.x - C;
    const dy = hover.y - C;
    const d = Math.hypot(dx, dy);
    if (d < R0 - 4 || d > R + 34) return null;
    let a = Math.atan2(dy, dx) + Math.PI / 2;
    if (a < 0) a += 2 * Math.PI;
    return Math.floor(a / step) % n;
  })();

  // Biggest coverage gain from the trade, shown in the hub.
  const delta = after
    ? categories
        .map((c) => ({ c, d: (after[c] ?? 0) - (mine[c] ?? 0) }))
        .sort((a, b) => b.d - a.d)[0]
    : undefined;

  return (
    <div className={`viz${compact ? " compact wheel" : ""}`}>
      <svg
        ref={ref}
        viewBox={`0 0 ${S} ${S}`}
        role="img"
        aria-label={`Season coverage: ${categories.map((c) => `${labelFor(c)} ${pct(mine[c] ?? 0)}`).join(", ")}`}
        onPointerMove={(e) => setHover(toView(e))}
        onPointerLeave={() => setHover(null)}
      >
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--grid)" />
        <circle cx={C} cy={C} r={(R + R0) / 2} fill="none" stroke="var(--grid)" />
        {categories.map((c, i) => (
          <g key={c}>
            <path d={wedge(i, R)} fill={hoverIdx === i ? "var(--surface-2)" : "transparent"} />
            <path d={wedge(i, rad(mine[c] ?? 0))} fill="var(--mine)" opacity={0.85} />
            {theirs && (
              <path
                d={wedge(i, rad(theirs[c] ?? 0), 0.07)}
                fill="var(--theirs)"
                fillOpacity={0.12}
                stroke="var(--theirs)"
                strokeWidth={2}
                strokeLinejoin="round"
              />
            )}
          </g>
        ))}
        {categories.map((c, i) => {
          const mid = start(i) + step / 2;
          const x = C + Math.cos(mid) * (R + 18);
          const y = C + Math.sin(mid) * (R + 18);
          const isGap = gaps.includes(c);
          return (
            <text key={`t-${c}`} x={x} y={y + 4} textAnchor={Math.cos(mid) > 0.2 ? "start" : Math.cos(mid) < -0.2 ? "end" : "middle"} className="label-strong">
              {compact && labelFor(c).length > 4 ? labelFor(c).slice(0, 3) : labelFor(c)}
              {isGap && <tspan className="subtle" dx={4} style={{ fill: "var(--accent)", fontWeight: 700 }}>gap</tspan>}
            </text>
          );
        })}
        {delta && delta.d > 0.005 ? (
          <>
            <text x={C} y={C - 2} textAnchor="middle" className="label-strong" style={{ fontSize: 15 }}>
              +{Math.round(delta.d * 100)}
            </text>
            <text x={C} y={C + 12} textAnchor="middle" style={{ fontSize: 9 }}>{labelFor(delta.c)}</text>
          </>
        ) : null}
      </svg>

      {hoverIdx !== null && (
        <div
          className="tooltip"
          style={toPct(C + Math.cos(start(hoverIdx) + step / 2) * R * 0.7, C + Math.sin(start(hoverIdx) + step / 2) * R * 0.7)}
        >
          <b>{labelFor(categories[hoverIdx]!)}</b>
          <div className="t-row"><span><span className="key" style={{ background: "var(--mine)" }} />{mineLabel}</span><span className="tabular">{pct(mine[categories[hoverIdx]!] ?? 0)}</span></div>
          {theirs && <div className="t-row"><span><span className="key" style={{ background: "var(--theirs)" }} />{theirsLabel}</span><span className="tabular">{pct(theirs[categories[hoverIdx]!] ?? 0)}</span></div>}
          {after && <div className="t-row"><span>After trade</span><span className="tabular">{pct(after[categories[hoverIdx]!] ?? 0)}</span></div>}
        </div>
      )}

      <div className="legend">
        <span><i className="dot" style={{ background: "var(--mine)", borderRadius: 3 }} />{mineLabel}</span>
        {theirs && <span><i className="dot" style={{ border: "2px solid var(--theirs)", background: "var(--theirs-wash)", borderRadius: 3 }} />{theirsLabel}</span>}
        {delta && delta.d > 0.005 && !compact && <span className="subtle">Hub: biggest coverage gain, in points</span>}
      </div>
    </div>
  );
}
