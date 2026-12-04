/**
 * Food-pairing identity: a color and a small cartoon per pairing. Always shown
 * next to the pairing's name, so color is never the only cue.
 */
import type { ReactNode } from "react";

export const PAIRING_STYLE: Record<string, { color: string; wash: string; label: string }> = {
  seafood: { color: "#2f8fc4", wash: "rgba(47, 143, 196, 0.16)", label: "Seafood" },
  poultry: { color: "#d9a441", wash: "rgba(217, 164, 65, 0.18)", label: "Poultry" },
  redmeat: { color: "#a3262f", wash: "rgba(163, 38, 47, 0.15)", label: "Red meat" },
  cheese: { color: "#e3bd2f", wash: "rgba(227, 189, 47, 0.2)", label: "Cheese" },
  spicy: { color: "#e0542e", wash: "rgba(224, 84, 46, 0.16)", label: "Spicy food" },
  dessert: { color: "#c776b2", wash: "rgba(199, 118, 178, 0.18)", label: "Dessert" },
};

const INK = { stroke: "currentColor", strokeWidth: 1.3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const ICONS: Record<string, ReactNode> = {
  // fish
  seafood: (
    <>
      <path d="M3 12 C7 6 14 6 18 12 C14 18 7 18 3 12 z" fill="#5fb0dc" {...INK} />
      <path d="M18 12 L22 8 L22 16 z" fill="#2f8fc4" {...INK} />
      <circle cx={8} cy={11} r={1} fill="currentColor" />
    </>
  ),
  // drumstick
  poultry: (
    <>
      <path d="M13 4 C18 3 21 7 19.5 11 C18.5 14 15 15 13 14 L9 18 L7 16 L11 12 C9.5 10 9.5 5 13 4 z" fill="#e2b25c" {...INK} />
      <circle cx={6} cy={19} r={1.8} fill="#f6efe2" {...INK} />
      <circle cx={4.5} cy={17} r={1.6} fill="#f6efe2" {...INK} />
    </>
  ),
  // steak
  redmeat: (
    <>
      <path d="M4 10 C4 5 11 3 16 5 C21 7 21 13 18 16 C15 19 9 20 6 17 C4 15 4 13 4 10 z" fill="#c0393f" {...INK} />
      <path d="M8 10 C9 8 12 8 13 10 C14 12 11 14 9 13 C8 12.5 7.6 11 8 10 z" fill="#f6e3d8" {...INK} />
    </>
  ),
  // cheese wedge
  cheese: (
    <>
      <path d="M3 16 L20 7 L21 16 z" fill="#f2cf4a" {...INK} />
      <path d="M3 16 L21 16 L21 19 L3 19 z" fill="#e3bd2f" {...INK} />
      <circle cx={14} cy={13} r={1.3} fill="#c99e1c" />
      <circle cx={17.5} cy={11.5} r={0.9} fill="#c99e1c" />
    </>
  ),
  // chili
  spicy: (
    <>
      <path d="M17 6 C20 9 19 16 13 19 C9 21 5 20 4 18 C9 18 12 14 13 9 C13.5 7 15 5.5 17 6 z" fill="#e0542e" {...INK} />
      <path d="M17 6 C17 4 18.5 3 20 3" fill="none" stroke="#3f8a3a" strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  // cake slice
  dessert: (
    <>
      <path d="M3 18 L21 18 L21 12 L3 12 z" fill="#f3d9b0" {...INK} />
      <path d="M3 12 L21 12 L21 9 L3 9 z" fill="#e8a2cf" {...INK} />
      <path d="M3 9 L21 9 L12 5 z" fill="#fff4f0" {...INK} />
      <circle cx={12} cy={4.5} r={1.5} fill="#d0303d" />
    </>
  ),
};

export function PairingIcon({ pairing, size = 18, x, y }: { pairing: string; size?: number; x?: number; y?: number }) {
  const icon = ICONS[pairing];
  if (!icon) return null;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false" className="season-icon" style={{ color: "var(--ink)", overflow: "visible", flex: "none" }}>
      {icon}
    </svg>
  );
}
