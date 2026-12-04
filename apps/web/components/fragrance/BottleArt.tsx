"use client";

import type { CatalogEntry } from "@qzips/core";
import { useId } from "react";
import { ACCORD_TINT as TINT, topAccords as topTags } from "./tints";

/** Cap finish by brand tier, so the tier reads at a glance. */
const CAP: Record<string, string> = {
  niche: "#c8a96a",
  designer: "#22252e",
  clone: "#b8bcc4",
  indie: "#b87333",
  celebrity: "#e7a1c0",
};

type Shape = { body: string; top: number; bottom: number };

/** Body silhouette by concentration (viewBox 0 0 120 160). */
const SHAPES: Record<string, Shape> = {
  EDT: { body: "M34,52 h52 a8,8 0 0 1 8,8 v84 a8,8 0 0 1 -8,8 h-52 a8,8 0 0 1 -8,-8 v-84 a8,8 0 0 1 8,-8 z", top: 52, bottom: 152 },
  EDP: { body: "M30,58 h60 a16,16 0 0 1 16,16 v62 a16,16 0 0 1 -16,16 h-60 a16,16 0 0 1 -16,-16 v-62 a16,16 0 0 1 16,-16 z", top: 58, bottom: 152 },
  Parfum: { body: "M26,72 h68 l8,8 v64 l-8,8 h-68 l-8,-8 v-64 z", top: 72, bottom: 152 },
  Extrait: { body: "M40,62 h40 l20,22 v46 l-20,22 h-40 l-20,-22 v-46 z", top: 62, bottom: 152 },
};

const initials = (brand: string) =>
  brand
    .replace(/[^A-Za-z0-9 &]/g, "")
    .split(/\s+|&/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/**
 * Generated "picture" of a fragrance: there are no product photos in the
 * catalog yet. Uses the real photo when entry.imageUrl is set.
 */
export function FragranceBottleArt({ entry, fill = 0.8, size = 160 }: { entry: CatalogEntry; fill?: number; size?: number }) {
  const id = useId().replace(/:/g, "");
  if (entry.imageUrl) {
    return <img src={entry.imageUrl} alt={`${entry.brand} ${entry.name}`} style={{ height: size, width: "auto", objectFit: "contain" }} />;
  }
  const shape = SHAPES[String(entry.meta?.concentration)] ?? SHAPES.EDP!;
  const tags = topTags(entry);
  const cap = CAP[String(entry.meta?.tier)] ?? CAP.designer!;
  const level = shape.top + (shape.bottom - shape.top) * (1 - Math.max(0, Math.min(1, fill)));
  const neckY = shape.top - 10;
  return (
    <svg viewBox="0 0 120 160" width={size * 0.75} height={size} role="img" aria-label={`${entry.brand} ${entry.name} bottle, about ${Math.round(fill * 100)}% full`}>
      <defs>
        <linearGradient id={`liq-${id}`} x1="0" y1="0" x2="1" y2="1">
          {tags.map((t, i) => (
            <stop key={t} offset={`${(i / Math.max(1, tags.length - 1)) * 100}%`} stopColor={TINT[t] ?? "#999"} />
          ))}
        </linearGradient>
        <clipPath id={`body-${id}`}>
          <path d={shape.body} />
        </clipPath>
      </defs>
      {/* cap + neck */}
      <rect x={44} y={neckY - 30} width={32} height={26} rx={4} fill={cap} />
      <rect x={44} y={neckY - 30} width={32} height={5} rx={2} fill="#fff" opacity={0.18} />
      <rect x={52} y={neckY - 5} width={16} height={16} fill="#d9dde3" opacity={0.9} />
      {/* glass */}
      <path d={shape.body} fill="#ffffff" opacity={0.32} />
      <g clipPath={`url(#body-${id})`}>
        <rect x={0} y={level} width={120} height={160 - level} fill={`url(#liq-${id})`} opacity={0.92} />
        <rect x={0} y={level} width={120} height={2} fill="#fff" opacity={0.45} />
        <rect x={30} y={shape.top} width={6} height={shape.bottom - shape.top} fill="#fff" opacity={0.35} />
      </g>
      <path d={shape.body} fill="none" stroke="#ffffff" strokeOpacity={0.85} strokeWidth={2} />
      {/* label */}
      <rect x={38} y={shape.top + (shape.bottom - shape.top) * 0.38} width={44} height={22} rx={3} fill="#fbfaf6" opacity={0.92} />
      <text
        x={60}
        y={shape.top + (shape.bottom - shape.top) * 0.38 + 15}
        textAnchor="middle"
        style={{ font: "700 11px var(--font-display, system-ui)", letterSpacing: "0.08em", fill: "#1b2340" }}
      >
        {initials(entry.brand)}
      </text>
    </svg>
  );
}
