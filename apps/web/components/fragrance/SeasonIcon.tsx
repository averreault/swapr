/**
 * Season identity: a color and an icon per season. Spring = green sprout,
 * summer = yellow sun, fall = orange leaf, winter = light-blue snowflake.
 * Always shown with the season's name, so color is never the only cue.
 */
import type { ReactNode } from "react";

export const SEASON_STYLE: Record<string, { color: string; wash: string; label: string }> = {
  spring: { color: "#4caf50", wash: "rgba(76, 175, 80, 0.16)", label: "Spring" },
  summer: { color: "#f2b705", wash: "rgba(242, 183, 5, 0.18)", label: "Summer" },
  fall: { color: "#ef7d22", wash: "rgba(239, 125, 34, 0.16)", label: "Fall" },
  winter: { color: "#5db7e8", wash: "rgba(93, 183, 232, 0.18)", label: "Winter" },
};

const INK = { stroke: "currentColor", strokeWidth: 1.3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const ICONS: Record<string, ReactNode> = {
  // sprout leaf
  spring: (
    <>
      <path d="M12 21 V12" stroke="#2e7d32" strokeWidth={1.8} strokeLinecap="round" />
      <path d="M12 13 C12 8 8 5 3.5 5.5 C3.5 10 7 13.5 12 13 z" fill="#66bb6a" {...INK} />
      <path d="M12 11 C12 6.5 15.5 3.5 20.5 4 C20.5 8.5 17 11.5 12 11 z" fill="#81c784" {...INK} />
    </>
  ),
  // sun
  summer: (
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
        const r = (a * Math.PI) / 180;
        return <line key={a} x1={12 + Math.cos(r) * 7.2} y1={12 + Math.sin(r) * 7.2} x2={12 + Math.cos(r) * 10} y2={12 + Math.sin(r) * 10} stroke="#f2b705" strokeWidth={2} strokeLinecap="round" />;
      })}
      <circle cx={12} cy={12} r={5.2} fill="#ffd54f" {...INK} />
    </>
  ),
  // maple-ish leaf
  fall: (
    <>
      <path
        d="M12 2.5 L13.6 6.5 L17 5 L16.2 8.8 L20.5 9 L17.5 12 L19.5 14.5 L15 14.5 L13.2 17.5 L12 15.5 L10.8 17.5 L9 14.5 L4.5 14.5 L6.5 12 L3.5 9 L7.8 8.8 L7 5 L10.4 6.5 z"
        fill="#ef7d22"
        {...INK}
      />
      <path d="M12 8 V21.5" stroke="#8d4a12" strokeWidth={1.5} strokeLinecap="round" />
    </>
  ),
  // snowflake
  winter: (
    <g stroke="#5db7e8" strokeWidth={1.8} strokeLinecap="round" fill="none">
      {[0, 60, 120].map((a) => (
        <g key={a} transform={`rotate(${a} 12 12)`}>
          <line x1={12} y1={2.5} x2={12} y2={21.5} />
          <path d="M9.5 4.5 L12 7 L14.5 4.5 M9.5 19.5 L12 17 L14.5 19.5" />
        </g>
      ))}
    </g>
  ),
};

export function SeasonIcon({ season, size = 18, x, y }: { season: string; size?: number; x?: number; y?: number }) {
  const icon = ICONS[season];
  if (!icon) return null;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false" className="season-icon" style={{ color: "var(--ink)", overflow: "visible", flex: "none" }}>
      {icon}
    </svg>
  );
}
