"use client";

import { useMemo } from "react";
import { labelDim, words } from "@/lib/category";
import { catalog, pointById, projection } from "@/lib/engine";
import { useSvgPointer } from "./useSvgPointer";

const W = 640;
const H = 440;
const PX = 24;
const PT = 30;
const PB = 34;

export interface ScentMapProps {
  /** Catalog ids the viewer owns. */
  mine: string[];
  /** Owned catalog id being traded away (draws the trade arrow). */
  leaving?: string;
  /** Catalog ids of incoming / candidate items. */
  incoming?: string[];
  /** Extra ids to emphasize with a label (e.g. compare selections). */
  labelIds?: string[];
  /** Show the shaded "taste territory" around owned items. */
  territory?: boolean;
  onSelect?: (catalogId: string) => void;
  selected?: string[];
  title?: string;
  /** Legend wording; defaults describe a shelf + trade. */
  legend?: { mine?: string; incoming?: string };
}

const sx = (x: number) => PX + ((x + 1) / 2) * (W - PX * 2);
const sy = (y: number) => PT + ((y + 1) / 2) * (H - PT - PB);

type Box = { x0: number; y0: number; x1: number; y1: number };
const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Greedy label placement: try right, left, above, below; skip a label that
 * can't be placed without overlap (the tooltip still names it). Labels are
 * placed in priority order, so the trade's two items always win.
 */
function placeLabels(ids: string[], dots: { x: number; y: number }[]) {
  const placed: Box[] = dots.map((d) => ({ x0: d.x - 7, y0: d.y - 7, x1: d.x + 7, y1: d.y + 7 }));
  const out: { id: string; x: number; y: number; anchor: "start" | "end" | "middle" }[] = [];
  ids.forEach((id, i) => {
    const p = pointById.get(id);
    const e = catalog.get(id);
    if (!p || !e) return;
    const x = sx(p.x), y = sy(p.y), w = e.name.length * 6.3 + 4, h = 13;
    const tries = [
      { x: x + 11, y: y + 4, anchor: "start" as const, box: { x0: x + 9, y0: y - 8, x1: x + 11 + w, y1: y + 6 } },
      { x: x - 11, y: y + 4, anchor: "end" as const, box: { x0: x - 11 - w, y0: y - 8, x1: x - 9, y1: y + 6 } },
      { x, y: y - 12, anchor: "middle" as const, box: { x0: x - w / 2, y0: y - 12 - h + 2, x1: x + w / 2, y1: y - 9 } },
      { x, y: y + 21, anchor: "middle" as const, box: { x0: x - w / 2, y0: y + 9, x1: x + w / 2, y1: y + 24 } },
    ].filter((t) => t.box.x0 >= 0 && t.box.x1 <= W && t.box.y0 >= 0 && t.box.y1 <= H);
    const own = { x0: x - 7, y0: y - 7, x1: x + 7, y1: y + 7 };
    const ok = tries.find((t) => !placed.some((b) => !(b.x0 === own.x0 && b.y0 === own.y0) && hit(b, t.box)));
    const pick = ok ?? (i < 2 ? tries[0] : undefined);
    if (pick) {
      placed.push(pick.box);
      out.push({ id, x: pick.x, y: pick.y, anchor: pick.anchor });
    }
  });
  return out;
}

/**
 * The whole catalog on one map. Position comes from a PCA of item features,
 * so nearby = similar. The viewer's collection is lit up, a soft territory
 * shows where their taste lives, and a proposed trade draws an arrow from
 * what you give to what you get: a long arrow means a real change of style.
 */
export function ScentMap({
  mine,
  leaving,
  incoming = [],
  labelIds = [],
  territory = true,
  onSelect,
  selected = [],
  title = words.map,
  legend = {},
}: ScentMapProps) {
  const { ref, hover, setHover, toView, toPct } = useSvgPointer(W, H);
  const mineSet = useMemo(() => new Set(mine), [mine]);
  const incomingSet = useMemo(() => new Set(incoming), [incoming]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const pts = useMemo(
    () => projection.points.map((p) => ({ id: p.id, x: sx(p.x), y: sy(p.y) })),
    [],
  );

  const nearest = useMemo(() => {
    if (!hover) return null;
    let best: (typeof pts)[number] | null = null;
    let bd = 18 * 18;
    for (const p of pts) {
      const d = (p.x - hover.x) ** 2 + (p.y - hover.y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }, [hover, pts]);

  const [ax, ay] = projection.axes;
  const axisText = (dims: string[]) => dims.slice(0, 2).map(labelDim).join(" · ");

  const from = leaving ? pointById.get(leaving) : undefined;
  const to = incoming[0] ? pointById.get(incoming[0]) : undefined;

  const labeled = [...new Set([...incoming.slice(0, 1), ...(leaving ? [leaving] : []), ...labelIds, ...incoming])];
  const statusOf = (id: string) =>
    incomingSet.has(id) ? "incoming" : id === leaving ? "leaving" : mineSet.has(id) ? "mine" : "other";

  const labels = useMemo(
    () =>
      placeLabels(
        labeled,
        pts.filter((p) => mineSet.has(p.id) || incomingSet.has(p.id) || p.id === leaving || selectedSet.has(p.id)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [labeled.join("|"), pts, mineSet, incomingSet, leaving, selectedSet],
  );

  const hoverEntry = nearest ? catalog.get(nearest.id) : undefined;
  const hoverStatus = nearest ? statusOf(nearest.id) : "other";

  return (
    <div className="viz">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}: ${mine.length} owned items plotted among ${pts.length} in the catalog. Left to right runs ${axisText(ax.negative)} to ${axisText(ax.positive)}; top to bottom runs ${axisText(ay.negative)} to ${axisText(ay.positive)}.`}
        onPointerMove={(e) => setHover(toView(e))}
        onPointerLeave={() => setHover(null)}
        onClick={() => nearest && onSelect?.(nearest.id)}
        style={{ cursor: onSelect && nearest ? "pointer" : "default" }}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--ink)" />
          </marker>
        </defs>

        {/* crosshair through the catalog's center; axis meanings sit outside the plot */}
        <line x1={sx(0)} x2={sx(0)} y1={PT - 6} y2={H - PB + 6} stroke="var(--grid)" />
        <line y1={sy(0)} y2={sy(0)} x1={PX - 6} x2={W - PX + 6} stroke="var(--grid)" />
        <text x={PX - 6} y={H - 6}>← {axisText(ax.negative)}</text>
        <text x={W - PX + 6} y={H - 6} textAnchor="end">{axisText(ax.positive)} →</text>
        <text x={sx(0)} y={14} textAnchor="middle">↑ {axisText(ay.negative)}</text>
        <text x={sx(0)} y={H - 6} textAnchor="middle">↓ {axisText(ay.positive)}</text>

        {territory && mine.length > 0 && (
          // group opacity so overlapping halos don't stack into a dark blob
          <g opacity={0.14}>
            {mine.map((id) => {
              const p = pointById.get(id);
              return p ? <circle key={id} cx={sx(p.x)} cy={sy(p.y)} r={46} fill="var(--mine)" /> : null;
            })}
          </g>
        )}

        {pts.map((p) => {
          const s = statusOf(p.id);
          if (s !== "other") return null;
          const isSel = selectedSet.has(p.id);
          return (
            <circle
              key={p.id}
              cx={p.x}
              cy={p.y}
              r={isSel ? 6 : 3.5}
              fill={isSel ? "var(--ink)" : "var(--dot-muted)"}
              stroke="var(--surface)"
              strokeWidth={isSel ? 2 : 0}
            />
          );
        })}

        {from && to && (() => {
          const x1 = sx(from.x), y1 = sy(from.y), x2 = sx(to.x), y2 = sy(to.y);
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (len < 24) return null;
          const k = (len - 12) / len; // stop short of the target dot
          const k0 = 8 / len;
          return (
            <line
              x1={x1 + (x2 - x1) * k0}
              y1={y1 + (y2 - y1) * k0}
              x2={x1 + (x2 - x1) * k}
              y2={y1 + (y2 - y1) * k}
              stroke="var(--ink)"
              strokeWidth={1.5}
              markerEnd="url(#arrow)"
              opacity={0.75}
            />
          );
        })()}

        {pts.map((p) => {
          const s = statusOf(p.id);
          if (s === "other") return null;
          if (s === "leaving")
            return <circle key={p.id} cx={p.x} cy={p.y} r={6} fill="var(--surface)" stroke="var(--mine)" strokeWidth={2.5} />;
          return (
            <circle
              key={p.id}
              cx={p.x}
              cy={p.y}
              r={s === "incoming" ? 8 : 6}
              fill={s === "incoming" ? "var(--theirs)" : "var(--mine)"}
              stroke="var(--surface)"
              strokeWidth={2}
            />
          );
        })}

        {labels.map(({ id, x, y, anchor }) => {
          const e = catalog.get(id)!;
          return (
            <text
              key={`l-${id}`}
              x={x}
              y={y}
              textAnchor={anchor}
              className="label-strong"
              stroke="var(--surface)"
              strokeWidth={4}
              paintOrder="stroke"
            >
              {e.name}
            </text>
          );
        })}

        {nearest && (
          <circle cx={nearest.x} cy={nearest.y} r={10} fill="none" stroke="var(--ink)" strokeWidth={1} />
        )}
      </svg>

      {nearest && hoverEntry && (
        <div className="tooltip" style={toPct(nearest.x, nearest.y)}>
          <b>{hoverEntry.name}</b>
          <div className="muted">{hoverEntry.brand}</div>
          <div className="subtle">
            {hoverStatus === "mine"
              ? `In your ${words.shelf}`
              : hoverStatus === "leaving"
                ? "You'd trade this away"
                : hoverStatus === "incoming"
                  ? "Proposed for you"
                  : onSelect
                    ? "Click to compare"
                    : "In catalog"}
          </div>
        </div>
      )}

      <div className="legend">
        <span><i className="dot" style={{ background: "var(--mine)" }} />{legend.mine ?? `Your ${words.shelf}`}</span>
        {leaving && <span><i className="dot" style={{ border: "2px solid var(--mine)", background: "transparent" }} />You give</span>}
        {incoming.length > 0 && <span><i className="dot" style={{ background: "var(--theirs)" }} />{legend.incoming ?? (incoming.length > 1 ? "Candidates" : "You get")}</span>}
        <span><i className="dot" style={{ background: "var(--dot-muted)" }} />Rest of catalog</span>
        {territory && mine.length > 0 && <span><i style={{ background: "var(--mine-wash)", height: 9, width: 14 }} />Your taste territory</span>}
      </div>
    </div>
  );
}
