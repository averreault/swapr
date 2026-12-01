"use client";

import { useMemo, useState, type ReactNode } from "react";
import { pct, useSvgPointer } from "./useSvgPointer";

export interface RadarSeries {
  id: string;
  label: string;
  /** CSS color, e.g. "var(--mine)". */
  color: string;
  values: Readonly<Record<string, number>>;
  /** Draw as a washed area (one series at most). */
  area?: boolean;
}

interface Props {
  axes: readonly string[];
  labelFor: (axis: string) => string;
  series: RadarSeries[];
  /**
   * Normalize each series to its own peak so *shapes* compare. A collection
   * average is always flatter than a single bottle; without this the bottle
   * would dwarf it.
   */
  normalize?: boolean;
  /** Small-card layout: short labels, larger type, no footnote. */
  compact?: boolean;
  /** Optional picture per axis, shown only inside that axis's tooltip. */
  iconFor?: (axis: string) => ReactNode;
  /**
   * Optional explanation per axis. When set, each axis label gets its own
   * info marker and becomes a hover/tap/Tab target for its tooltip.
   */
  describe?: (axis: string) => string | undefined;
  /** Axes whose labels get a light-yellow highlight (the dominant accords). */
  highlight?: readonly string[];
  /** Legend wording for the highlight. */
  highlightLabel?: string;
}

const S = 360;
const C = S / 2;
const R_FULL = 118;

export function AccordRadar({
  axes,
  labelFor: fullLabel,
  series,
  normalize = true,
  compact = false,
  iconFor,
  describe,
  highlight = [],
  highlightLabel = "Dominant accords",
}: Props) {
  const hl = new Set(highlight);
  const info = Boolean(describe);
  const labelFor = compact || info ? (a: string) => fullLabel(a).split(" / ")[0]! : fullLabel;
  // Centered labels with an info marker need a little room around the rim.
  const R = info ? (compact ? 104 : 108) : R_FULL;
  const { ref, hover, setHover, toView, toPct } = useSvgPointer(S, S);
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  // Rounded so server and browser render identical attributes (Math.cos can differ in the last digit).
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const at = (i: number, r: number) => ({ x: r2(C + Math.cos(angle(i)) * r), y: r2(C + Math.sin(angle(i)) * r) });

  const scaled = useMemo(
    () =>
      series.map((s) => {
        const peak = normalize ? Math.max(1e-6, ...axes.map((a) => s.values[a] ?? 0)) : 1;
        return { ...s, norm: axes.map((a) => Math.min(1, (s.values[a] ?? 0) / peak)) };
      }),
    [series, axes, normalize],
  );

  // Keyboard users can tab to each axis; that wins over the pointer.
  const [focusAxis, setFocusAxis] = useState<number | null>(null);
  const pointerAxis = useMemo(() => {
    if (!hover) return null;
    const dx = hover.x - C;
    const dy = hover.y - C;
    if (Math.hypot(dx, dy) < 14 || Math.hypot(dx, dy) > R + 50) return null;
    let a = Math.atan2(dy, dx) + Math.PI / 2;
    if (a < 0) a += 2 * Math.PI;
    return Math.round(a / ((2 * Math.PI) / n)) % n;
  }, [hover, n]);
  const hoverAxis = focusAxis ?? pointerAxis;

  const path = (vals: number[]) =>
    vals.map((v, i) => {
      const p = at(i, Math.max(0.02, v) * R);
      return `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join("") + "Z";

  return (
    <div className={`viz${compact ? " compact" : ""}`}>
      <svg
        ref={ref}
        viewBox={`0 0 ${S} ${S}`}
        role="img"
        aria-label={`Accord profile radar comparing ${series.map((s) => s.label).join(", ")}`}
        onPointerMove={(e) => setHover(toView(e))}
        onPointerLeave={() => setHover(null)}
      >
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <polygon
            key={r}
            points={axes.map((_, i) => { const p = at(i, r * R); return `${p.x},${p.y}`; }).join(" ")}
            fill="none"
            stroke="var(--grid)"
          />
        ))}
        {axes.map((a, i) => {
          const p = at(i, R);
          const cos = Math.cos(angle(i));
          const strong = hoverAxis === i ? "label-strong" : undefined;
          if (info) {
            // Centered label + its own info marker, so side labels don't run wide.
            const l = at(i, R + (compact ? 24 : 20));
            const d = describe?.(a);
            const fs = compact ? 15 : 11;
            const w = (labelFor(a).length + 2) * fs * 0.58 + 12;
            return (
              <g key={a}>
                <line x1={C} y1={C} x2={p.x} y2={p.y} stroke={hoverAxis === i ? "var(--axis)" : "var(--grid)"} />
                {/* Each accord is its own info target: hover, tap or tab to it. */}
                <g
                  className="axis-target"
                  tabIndex={0}
                  role="img"
                  aria-label={`${fullLabel(a)}${d ? `: ${d}` : ""}`}
                  onFocus={() => setFocusAxis(i)}
                  onBlur={() => setFocusAxis(null)}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <rect
                    x={l.x - w / 2}
                    y={l.y - fs * 0.9}
                    width={w}
                    height={fs * 1.8}
                    rx={fs * 0.9}
                    className={`axis-hit${hl.has(a) ? " hl" : ""}`}
                    fill={hl.has(a) ? "var(--hl)" : hoverAxis === i ? "var(--surface-2)" : "transparent"}
                  />
                  <text x={l.x} y={l.y + fs * 0.35} textAnchor="middle" className={strong}>
                    {labelFor(a)}
                    <tspan className="axis-info" dx={fs * 0.3}>ⓘ</tspan>
                  </text>
                </g>
              </g>
            );
          }
          const l = at(i, R + 18);
          return (
            <g key={a}>
              <line x1={C} y1={C} x2={p.x} y2={p.y} stroke={hoverAxis === i ? "var(--axis)" : "var(--grid)"} />
              <text
                x={l.x}
                y={l.y + 4}
                textAnchor={Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end"}
                className={strong}
              >
                {labelFor(a)}
              </text>
            </g>
          );
        })}
        {scaled.map((s) => (
          <path
            key={s.id}
            d={path(s.norm)}
            fill={s.area ? s.color : "none"}
            fillOpacity={s.area ? 0.12 : 0}
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}
        {hoverAxis !== null &&
          scaled.map((s) => {
            const p = at(hoverAxis, Math.max(0.02, s.norm[hoverAxis]!) * R);
            return <circle key={s.id} cx={p.x} cy={p.y} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />;
          })}
      </svg>

      {hoverAxis !== null && (
        <div
          className="tooltip"
          style={(() => {
            // Anchor toward the center for side axes so it stays inside the chart
            // (it would be clipped on the back of a flipped card).
            const pt = at(hoverAxis, R);
            const side = pt.x < S * 0.35 ? "left" : pt.x > S * 0.65 ? "right" : "center";
            return {
              ...toPct(pt.x, pt.y),
              ...(side === "left" ? { left: 0 } : side === "right" ? { left: "auto", right: 0 } : {}),
              transform: side === "center" ? "translate(-50%, calc(-100% - 12px))" : "translateY(calc(-100% - 12px))",
            };
          })()}
        >
          <div className="t-head">
            {iconFor?.(axes[hoverAxis]!)}
            <b>{fullLabel(axes[hoverAxis]!)}</b>
          </div>
          {describe?.(axes[hoverAxis]!) && <div className="t-desc">{describe(axes[hoverAxis]!)}</div>}
          {scaled.map((s) => (
            <div className="t-row" key={s.id}>
              <span><span className="key" style={{ background: s.color }} />{s.label}</span>
              <span className="tabular">{pct(s.norm[hoverAxis]!)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="legend">
        {series.map((s) => (
          <span key={s.id}><i style={{ background: s.color }} />{s.label}</span>
        ))}
        {highlight.length > 0 && <span><i style={{ background: "var(--hl)", height: 10, width: 16, borderRadius: 5 }} />{highlightLabel}</span>}
        {normalize && !compact && <span className="subtle">Shapes scaled to each one's strongest accord</span>}
      </div>
    </div>
  );
}
