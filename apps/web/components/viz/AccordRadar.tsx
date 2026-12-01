"use client";

import { useMemo } from "react";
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
}

const S = 360;
const C = S / 2;
const R = 118;

export function AccordRadar({ axes, labelFor: fullLabel, series, normalize = true, compact = false }: Props) {
  const labelFor = compact ? (a: string) => fullLabel(a).split(" / ")[0]! : fullLabel;
  const { ref, hover, setHover, toView, toPct } = useSvgPointer(S, S);
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i: number, r: number) => ({ x: C + Math.cos(angle(i)) * r, y: C + Math.sin(angle(i)) * r });

  const scaled = useMemo(
    () =>
      series.map((s) => {
        const peak = normalize ? Math.max(1e-6, ...axes.map((a) => s.values[a] ?? 0)) : 1;
        return { ...s, norm: axes.map((a) => Math.min(1, (s.values[a] ?? 0) / peak)) };
      }),
    [series, axes, normalize],
  );

  const hoverAxis = useMemo(() => {
    if (!hover) return null;
    const dx = hover.x - C;
    const dy = hover.y - C;
    if (Math.hypot(dx, dy) < 14 || Math.hypot(dx, dy) > R + 50) return null;
    let a = Math.atan2(dy, dx) + Math.PI / 2;
    if (a < 0) a += 2 * Math.PI;
    return Math.round(a / ((2 * Math.PI) / n)) % n;
  }, [hover, n]);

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
          const l = at(i, R + 18);
          const cos = Math.cos(angle(i));
          return (
            <g key={a}>
              <line x1={C} y1={C} x2={p.x} y2={p.y} stroke={hoverAxis === i ? "var(--axis)" : "var(--grid)"} />
              <text
                x={l.x}
                y={l.y + 4}
                textAnchor={Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end"}
                className={hoverAxis === i ? "label-strong" : undefined}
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
        <div className="tooltip" style={toPct(at(hoverAxis, R).x, at(hoverAxis, R).y)}>
          <b>{labelFor(axes[hoverAxis]!)}</b>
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
        {normalize && !compact && <span className="subtle">Shapes scaled to each one's strongest accord</span>}
      </div>
    </div>
  );
}
