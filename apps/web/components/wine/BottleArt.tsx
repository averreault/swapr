"use client";

import type { CatalogEntry } from "@qzips/core";
import { useId } from "react";

type Shape = { body: string; shoulder: number; label: [number, number]; capsule: number };

/**
 * Bottle silhouettes (viewBox 0 0 120 160), chosen the way the trade does:
 * Bordeaux (high shoulders) for Cabernet, Merlot, Tempranillo...; Burgundy
 * (sloping) for Pinot, Chardonnay, Rhône, Nebbiolo; a tall flute for
 * Riesling and Provence rosé; a heavy Champagne bottle; a bulb-necked port.
 */
const SHAPES: Record<string, Shape> = {
  bordeaux: { body: "M54,8 h12 v38 c0,8 14,10 14,22 v80 a6,6 0 0 1 -6,6 h-28 a6,6 0 0 1 -6,-6 v-80 c0,-12 14,-14 14,-22 z", shoulder: 66, label: [92, 40], capsule: 34 },
  burgundy: { body: "M54,8 h12 v26 c0,20 18,30 18,52 v62 a6,6 0 0 1 -6,6 h-36 a6,6 0 0 1 -6,-6 v-62 c0,-22 18,-32 18,-52 z", shoulder: 80, label: [98, 48], capsule: 30 },
  flute: { body: "M55,6 h10 v30 c0,22 12,32 12,50 v62 a5,5 0 0 1 -5,5 h-24 a5,5 0 0 1 -5,-5 v-62 c0,-18 12,-28 12,-50 z", shoulder: 80, label: [100, 32], capsule: 30 },
  champagne: { body: "M53,10 h14 v22 c0,22 20,30 20,52 v64 a6,6 0 0 1 -6,6 h-42 a6,6 0 0 1 -6,-6 v-64 c0,-22 20,-30 20,-52 z", shoulder: 80, label: [100, 52], capsule: 52 },
  port: { body: "M54,8 h12 v26 c0,4 6,4 6,8 c0,6 -6,6 -6,10 c0,8 14,10 14,22 v74 a6,6 0 0 1 -6,6 h-28 a6,6 0 0 1 -6,-6 v-74 c0,-12 14,-14 14,-22 c0,-4 -6,-4 -6,-10 c0,-4 6,-4 6,-8 z", shoulder: 74, label: [96, 40], capsule: 30 },
};

/** Liquid color by type, and glass tint (reds come in dark green glass). */
const LIQUID: Record<string, string> = {
  red: "#5b0f1e", white: "#e8d58a", rose: "#f2a7a0", sparkling: "#eadb95", dessert: "#d99a2b", fortified: "#3d0a14",
};
const GLASS: Record<string, { color: string; opacity: number }> = {
  red: { color: "#1f3a2a", opacity: 0.55 },
  white: { color: "#b7c98f", opacity: 0.35 },
  rose: { color: "#ffffff", opacity: 0.15 },
  sparkling: { color: "#22402c", opacity: 0.5 },
  dessert: { color: "#ffffff", opacity: 0.12 },
  fortified: { color: "#101a14", opacity: 0.6 },
};
/** Capsule (foil or wax) by producer tier, so it reads at a glance. */
const CAPSULE: Record<string, string> = {
  icon: "#b8933a",
  classic: "#6d1a2a",
  boutique: "#2f4f3a",
  natural: "#b03a2e",
  value: "#b8bcc4",
};

function shapeFor(entry: CatalogEntry): Shape {
  const type = String(entry.meta?.type);
  const grapes = String(entry.meta?.grapes ?? "");
  if (type === "sparkling") return SHAPES.champagne!;
  if (type === "fortified") return SHAPES.port!;
  if (/Riesling|Grüner/.test(grapes) || (type === "rose" && entry.meta?.region === "Provence")) return SHAPES.flute!;
  if (/^(Pinot Noir|Chardonnay|Syrah|Grenache|Mourvèdre|Nebbiolo|Gamay|Chenin|Viognier|Nerello|Zweigelt|Pinotage)/.test(grapes)) return SHAPES.burgundy!;
  return SHAPES.bordeaux!;
}

const initials = (brand: string) =>
  brand
    .replace(/^(Château|Domaine|Maison|Bodegas|Tenuta|Marchesi|Dr\.|Gut)\s+/i, "")
    .replace(/[^\p{L}0-9 &.]/gu, "")
    .split(/\s+|&/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/**
 * Generated "picture" of a wine bottle: shape, glass and wine color from the
 * catalog, a capsule colored by producer tier and a label with the vintage.
 * `fill` is condition: a tired bottle shows a lower fill (ullage).
 * `count` > 1 adds a "×6" badge for a multi-bottle lot.
 */
export function WineBottleArt({ entry, fill = 1, size = 160, count = 1 }: { entry: CatalogEntry; fill?: number; size?: number; count?: number }) {
  const id = useId().replace(/:/g, "");
  if (entry.imageUrl) {
    return <img src={entry.imageUrl} alt={`${entry.brand} ${entry.name}`} style={{ height: size, width: "auto", objectFit: "contain" }} />;
  }
  const type = String(entry.meta?.type ?? "red");
  const shape = shapeFor(entry);
  const glass = GLASS[type] ?? GLASS.red!;
  const capsule = CAPSULE[String(entry.meta?.tier)] ?? CAPSULE.classic!;
  // Full bottles fill into the neck; condition below ~100% shows as ullage down to the shoulder.
  const ullage = Math.max(0, Math.min(1, (1 - fill) / 0.2));
  const level = shape.capsule + 4 + ullage * (shape.shoulder - shape.capsule);
  const [labelY, labelH] = shape.label;
  const vintage = entry.year ? String(entry.year) : "";
  return (
    <svg
      viewBox="0 0 120 160"
      width={size * 0.75}
      height={size}
      role="img"
      aria-label={`${entry.brand} ${entry.name}, ${count > 1 ? `${count} bottles, ` : ""}condition about ${Math.round(fill * 100)}%`}
    >
      <defs>
        <clipPath id={`wb-${id}`}>
          <path d={shape.body} />
        </clipPath>
      </defs>
      {count > 1 && (
        // A second bottle peeking out behind, for multi-bottle lots.
        <g transform="translate(14 4)" opacity={0.45}>
          <path d={shape.body} fill={LIQUID[type] ?? LIQUID.red} />
          <path d={shape.body} fill={glass.color} opacity={glass.opacity} />
        </g>
      )}
      <g clipPath={`url(#wb-${id})`}>
        <rect x={0} y={0} width={120} height={160} fill="#ffffff" opacity={0.35} />
        <rect x={0} y={level} width={120} height={160 - level} fill={LIQUID[type] ?? LIQUID.red} />
        <rect x={0} y={0} width={120} height={160} fill={glass.color} opacity={glass.opacity} />
        {/* glass highlight */}
        <rect x={45} y={shape.shoulder - 6} width={5} height={150 - shape.shoulder} rx={2.5} fill="#fff" opacity={0.28} />
        {/* capsule / foil */}
        <rect x={0} y={0} width={120} height={shape.capsule} fill={capsule} />
        <rect x={0} y={shape.capsule - 3} width={120} height={1.5} fill="#000" opacity={0.18} />
      </g>
      <path d={shape.body} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={1.5} />
      {/* label */}
      <rect x={40} y={labelY} width={40} height={labelH} rx={2} fill="#fbf7ee" />
      <rect x={43} y={labelY + 3} width={34} height={labelH - 6} rx={1} fill="none" stroke={capsule} strokeWidth={0.8} opacity={0.7} />
      <text x={60} y={labelY + labelH * 0.5} textAnchor="middle" style={{ font: "700 11px var(--font-display, system-ui)", letterSpacing: "0.06em", fill: "#2a1015" }}>
        {initials(entry.brand)}
      </text>
      {vintage && (
        <text x={60} y={labelY + labelH * 0.5 + 11} textAnchor="middle" style={{ font: "600 8.5px var(--font-display, system-ui)", letterSpacing: "0.04em", fill: "#6d1a2a" }}>
          {vintage}
        </text>
      )}
      {count > 1 && (
        <g>
          <circle cx={98} cy={24} r={13} fill="var(--accent)" />
          <text x={98} y={28.5} textAnchor="middle" style={{ font: "700 12px var(--font-display, system-ui)", fill: "#fff" }}>×{count}</text>
        </g>
      )}
    </svg>
  );
}
