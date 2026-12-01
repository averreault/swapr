"use client";

import { useCallback, useRef, useState, type PointerEvent } from "react";

/**
 * Converts pointer events on an SVG into viewBox coordinates, and viewBox
 * coordinates back into CSS pixels for positioning an HTML tooltip.
 */
export function useSvgPointer(viewW: number, viewH: number) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  const toView = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      const r = ref.current!.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * viewW, y: ((e.clientY - r.top) / r.height) * viewH };
    },
    [viewW, viewH],
  );

  /** Percent offsets usable as `left`/`top` of an absolutely positioned tooltip. */
  const toPct = useCallback(
    (x: number, y: number) => ({ left: `${(x / viewW) * 100}%`, top: `${(y / viewH) * 100}%` }),
    [viewW, viewH],
  );

  return { ref, hover, setHover, toView, toPct };
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
