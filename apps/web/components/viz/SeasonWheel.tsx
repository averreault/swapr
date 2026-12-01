"use client";

import type { ReactNode } from "react";
import { pct, useSvgPointer } from "./useSvgPointer";

interface Props {
  categories: readonly string[];
  labelFor: (c: string) => string;
  /** Filled series (shares summing to 1), drawn in each category's color. */
  fill: Readonly<Record<string, number>>;
  fillLabel: string;
  /** Optional second series, drawn as an ink outline for comparison. */
  outline?: Readonly<Record<string, number>>;
  outlineLabel?: string;
  /** Categories flagged as gaps (e.g. seasons the shelf is short on). */
  gaps?: string[];
  /** Per-category color and icon (e.g. snowflake for winter). */
  colorFor?: (c: string) => string;
  iconFor?: (c: string, x: number, y: number, size: number) => ReactNode;
  /** Optional content for the hub (e.g. the main season's icon). */
  hub?: (x: number, y: number, size: number) => ReactNode;
  compact?: boolean;
}

const S = 340;
const C = S / 2;
const R = 96;
const R0 = 26;

/**
 * Polar-area wheel for a cyclic distribution (seasons, months, hours).
 * Each wedge wears its category's color; area is proportional to share
 * (radius uses sqrt). Icons, names and percentages sit on the rim.
 */
export function SeasonWheel({
  categories,
  labelFor,
  fill,
  fillLabel,
  outline,
  outlineLabel,
  gaps = [],
  colorFor = () => "var(--mine)",
  iconFor,
  hub,
  compact = false,
}: Props) {
  const { ref, hover, setHover, toView, toPct } = useSvgPointer(S, S);
  const n = categories.length;
  const step = (2 * Math.PI) / n;
  // With 4 categories the wedges sit on the diagonals (labels above/below);
  // otherwise turn half a step so no label lands beside the wheel on the horizontal.
  const offset = n % 4 === 0 ? 0 : step / 2;
  const start = (i: number) => -Math.PI / 2 - offset + i * step;
  const peak = Math.max(1e-6, ...categories.map((c) => Math.max(fill[c] ?? 0, outline?.[c] ?? 0)));
  const rad = (v: number) => R0 + Math.sqrt(v / peak) * (R - R0);

  const wedge = (i: number, r: number, gap = 0.04) => {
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
    if (d < R0 - 4 || d > R + 56) return null;
    let a = Math.atan2(dy, dx) + Math.PI / 2 + offset;
    while (a < 0) a += 2 * Math.PI;
    return Math.floor(a / step) % n;
  })();

  const iconSize = compact ? 30 : 30;
  const fs = compact ? 17 : 16;

  return (
    <div className={`viz season-wheel${compact ? " compact" : ""}`}>
      <svg
        ref={ref}
        viewBox={`0 0 ${S} ${S}`}
        role="img"
        aria-label={`${fillLabel}: ${categories.map((c) => `${labelFor(c)} ${pct(fill[c] ?? 0)}`).join(", ")}${outline ? `. ${outlineLabel}: ${categories.map((c) => `${labelFor(c)} ${pct(outline[c] ?? 0)}`).join(", ")}` : ""}`}
        onPointerMove={(e) => setHover(toView(e))}
        onPointerLeave={() => setHover(null)}
      >
        {categories.map((c, i) => (
          <g key={c}>
            {/* faint full-size track in the season's color */}
            <path d={wedge(i, R)} fill={colorFor(c)} opacity={hoverIdx === i ? 0.22 : 0.12} />
            <path d={wedge(i, rad(fill[c] ?? 0))} fill={colorFor(c)} opacity={0.9} />
            {outline && (
              <path d={wedge(i, rad(outline[c] ?? 0), 0.07)} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />
            )}
          </g>
        ))}
        {hub?.(C - 14, C - 14, 28)}
        {categories.map((c, i) => {
          const mid = start(i) + step / 2;
          const isGap = gaps.includes(c);
          // Label block (icon, name, %) sits just outside the rim: above it for
          // the upper seasons, below it for the lower ones, so it never covers a wedge.
          const blockH = iconSize + fs * 2 + 6;
          const x = Math.round((C + Math.cos(mid) * (R + 26)) * 100) / 100;
          const edgeY = Math.round((C + Math.sin(mid) * (R + 8)) * 100) / 100;
          const top = Math.sin(mid) < 0 ? edgeY - blockH : edgeY;
          return (
            <g key={`t-${c}`}>
              {iconFor?.(c, x - iconSize / 2, top, iconSize)}
              <text x={x} y={top + iconSize + fs} textAnchor="middle" className="label-strong" style={{ fontSize: fs }}>
                {labelFor(c)}
              </text>
              <text x={x} y={top + iconSize + fs * 2 + 2} textAnchor="middle" style={{ fontSize: fs - 2 }}>
                {pct(fill[c] ?? 0)}
                {isGap ? " · gap" : ""}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && (
        <div
          className="tooltip"
          style={toPct(C + Math.cos(start(hoverIdx) + step / 2) * R * 0.6, C + Math.sin(start(hoverIdx) + step / 2) * R * 0.6)}
        >
          <b>{labelFor(categories[hoverIdx]!)}</b>
          <div className="t-row"><span><span className="key" style={{ background: colorFor(categories[hoverIdx]!) }} />{fillLabel}</span><span className="tabular">{pct(fill[categories[hoverIdx]!] ?? 0)}</span></div>
          {outline && <div className="t-row"><span><span className="key" style={{ background: "transparent", outline: "2px solid var(--ink)" }} />{outlineLabel}</span><span className="tabular">{pct(outline[categories[hoverIdx]!] ?? 0)}</span></div>}
        </div>
      )}

      {outline && (
        <div className="legend" style={{ justifyContent: "center" }}>
          <span><i className="dot" style={{ background: `linear-gradient(90deg,${categories.map((c) => colorFor(c)).join(",")})`, borderRadius: 3 }} />{fillLabel}</span>
          <span><i className="dot" style={{ border: "2px solid var(--ink)", background: "transparent", borderRadius: 3 }} />{outlineLabel}</span>
        </div>
      )}
    </div>
  );
}
