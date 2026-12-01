/**
 * Cartoon icons for the 12 fragrance accords. Flat fills with an ink
 * outline (currentColor), so they read in light and dark mode. They work
 * inline in HTML or nested inside another SVG (pass x/y).
 *
 * Decorative: every use sits next to the accord's name in text.
 */
import type { ReactNode } from "react";

const INK = { stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const ICONS: Record<string, ReactNode> = {
  // lemon slice
  citrus: (
    <>
      <circle cx={12} cy={12} r={9} fill="#f2c94c" {...INK} />
      <circle cx={12} cy={12} r={6.4} fill="#fff1b8" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <line key={a} x1={12} y1={12} x2={12 + Math.cos((a * Math.PI) / 180) * 6.2} y2={12 + Math.sin((a * Math.PI) / 180) * 6.2} stroke="#f2c94c" strokeWidth={1.3} />
      ))}
      <circle cx={12} cy={12} r={1} fill="#f2c94c" />
    </>
  ),
  // water drop
  aquatic: (
    <>
      <path d="M12 2.5 C12 2.5 5 10.5 5 15 a7 7 0 0 0 14 0 C19 10.5 12 2.5 12 2.5 z" fill="#56b4d3" {...INK} />
      <path d="M9 15.5 a3 3 0 0 0 2.5 3" fill="none" stroke="#e8f7fc" strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  // leaf
  green: (
    <>
      <path d="M4.5 19.5 C4.5 10 10.5 4 20 4 C20 13.5 14 19.5 4.5 19.5 z" fill="#7fb069" {...INK} />
      <path d="M4.5 19.5 L15 9 M10 14 L10 10.5 M12.5 11.5 L15.5 11.5" fill="none" stroke="#2f5d27" strokeWidth={1.2} strokeLinecap="round" />
    </>
  ),
  // lavender sprig
  aromatic: (
    <>
      <path d="M12 22 L12 9" stroke="#5b8a3a" strokeWidth={1.6} strokeLinecap="round" />
      <path d="M12 16 C9.5 15.5 8 14 7.5 12.5" fill="none" stroke="#5b8a3a" strokeWidth={1.3} strokeLinecap="round" />
      {[3, 6, 9, 12].map((y, i) => (
        <g key={y}>
          <ellipse cx={10.3} cy={y + 1} rx={1.8} ry={2.2} fill="#9b8ad6" {...INK} strokeWidth={1} />
          {i < 3 && <ellipse cx={13.7} cy={y + 2.5} rx={1.8} ry={2.2} fill="#b3a5e6" {...INK} strokeWidth={1} />}
        </g>
      ))}
    </>
  ),
  // log with rings
  woody: (
    <>
      <path d="M4 8 H17 V18 H4 a2.2 5 0 0 1 0 -10 z" fill="#9a7356" {...INK} />
      <path d="M7 11 H13 M6 14.5 H11" stroke="#6e4d36" strokeWidth={1.2} strokeLinecap="round" />
      <ellipse cx={17} cy={13} rx={3.6} ry={5} fill="#e2bf91" {...INK} />
      <ellipse cx={17} cy={13} rx={2.1} ry={3} fill="none" stroke="#b98e5e" strokeWidth={1} />
      <ellipse cx={17} cy={13} rx={0.8} ry={1.2} fill="#b98e5e" />
      <path d="M8 8 L9.5 5.5 L11 8" fill="#7fb069" {...INK} strokeWidth={1} />
    </>
  ),
  // smoke wisps over an ember
  smoky: (
    <>
      <ellipse cx={12} cy={19.5} rx={6.5} ry={2.2} fill="#5f5656" {...INK} />
      <ellipse cx={11} cy={19} rx={2} ry={0.8} fill="#e07b39" />
      {[8, 12, 16].map((x, i) => (
        <path
          key={x}
          d={`M${x} 16.5 c-2 -2 2 -3.5 0 -5.5 c-2 -2 2 -3.5 0 -5.5`}
          fill="none"
          stroke="#8a8585"
          strokeWidth={1.8}
          strokeLinecap="round"
          opacity={i === 1 ? 1 : 0.8}
        />
      ))}
    </>
  ),
  // amber gem
  amber: (
    <>
      <path d="M12 3 L19.5 9 L16.5 20.5 H7.5 L4.5 9 z" fill="#d08a2e" {...INK} />
      <path d="M4.5 9 H19.5 M12 3 L9.5 9 L12 20.5 L14.5 9 z" fill="#e7a94c" stroke="#9c5f16" strokeWidth={0.9} strokeLinejoin="round" />
      <path d="M7.5 7.5 L9 6" stroke="#fff3d6" strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  // chili pepper
  spicy: (
    <>
      <path d="M17 6 C19.5 9 19 15 14 19 C10.5 21.8 5.5 21.5 4.5 20.5 C9 19 12.5 14.5 13 9.5 C13.3 7 15 5.5 17 6 z" fill="#d9472b" {...INK} />
      <path d="M15 6.2 C15.5 4 17 3 19 3.5 M17 6 C18 5.5 19 6.5 18.6 7.5" fill="#5b8a3a" stroke="#3f6b27" strokeWidth={1.4} strokeLinecap="round" />
      <path d="M8.5 18 C10.5 16.5 12 14.5 12.6 12" fill="none" stroke="#ff9a85" strokeWidth={1.2} strokeLinecap="round" />
    </>
  ),
  // cupcake
  gourmand: (
    <>
      <path d="M5.5 13 H18.5 L16.5 21 H7.5 z" fill="#a8714a" {...INK} />
      <path d="M9 13.5 L9.8 20.5 M12 13.5 V20.5 M15 13.5 L14.2 20.5" stroke="#7a4e2f" strokeWidth={1} />
      <path d="M4.5 13 C4.5 10 7 9.5 8 9.5 C8 7 10 5.5 12 5.5 C14 5.5 16 7 16 9.5 C17 9.5 19.5 10 19.5 13 z" fill="#f6e1c3" {...INK} />
      <circle cx={12} cy={4.5} r={1.8} fill="#d9472b" {...INK} strokeWidth={1} />
    </>
  ),
  // cherries
  fruity: (
    <>
      <path d="M8 15 C9 10 11 6 15.5 3.5 M16 15.5 C15.5 11 15.5 7 15.5 3.5" fill="none" stroke="#5b8a3a" strokeWidth={1.4} strokeLinecap="round" />
      <path d="M15.5 3.5 C17.5 2.5 20 3.5 20.5 5 C18.5 5.8 16.5 5 15.5 3.5 z" fill="#7fb069" {...INK} strokeWidth={1} />
      <circle cx={7.5} cy={17} r={4} fill="#e0456a" {...INK} />
      <circle cx={16.5} cy={17.5} r={4} fill="#e46a8a" {...INK} />
      <path d="M5.8 15.5 a1.6 1.6 0 0 1 1.6 -1.2 M14.8 16 a1.6 1.6 0 0 1 1.6 -1.2" fill="none" stroke="#ffd6e0" strokeWidth={1.2} strokeLinecap="round" />
    </>
  ),
  // flower
  floral: (
    <>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle
          key={a}
          cx={12 + Math.cos(((a - 90) * Math.PI) / 180) * 5}
          cy={12 + Math.sin(((a - 90) * Math.PI) / 180) * 5}
          r={4}
          fill="#eaa6c4"
          {...INK}
        />
      ))}
      <circle cx={12} cy={12} r={3} fill="#f2c94c" {...INK} />
    </>
  ),
  // soft cloud with sparkles
  musky: (
    <>
      <path d="M6.5 18.5 a3.8 3.8 0 0 1 -0.4 -7.5 a5 5 0 0 1 9.6 -1.5 a4.2 4.2 0 0 1 2.3 8.9 z" fill="#d9cdea" {...INK} />
      <path d="M19 3.5 V6.5 M17.5 5 H20.5 M4.5 4 V6 M3.5 5 H5.5" stroke="#9b8ad6" strokeWidth={1.3} strokeLinecap="round" />
    </>
  ),
};

export function hasAccordIcon(accord: string) {
  return accord in ICONS;
}

export function AccordIcon({ accord, size = 20, x, y }: { accord: string; size?: number; x?: number; y?: number }) {
  const icon = ICONS[accord];
  if (!icon) return null;
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      className="accord-icon"
      style={{ color: "var(--ink)", overflow: "visible", flex: "none" }}
    >
      {icon}
    </svg>
  );
}
