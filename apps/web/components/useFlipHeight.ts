"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Flip cards need an explicit height (their faces are stacked absolutely).
 * This measures the visible face's content and returns it as a min-height,
 * so the card is exactly as tall as what it shows, and grows smoothly when it
 * flips to a longer back. In a stretch grid row, neighbors match it.
 */
export function useFlipHeight(flipped: boolean) {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const el = flipped ? backRef.current : frontRef.current;
    if (!el) return;
    const face = el.parentElement!;
    const measure = () => {
      const cs = getComputedStyle(face);
      const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
      setHeight(Math.ceil(el.offsetHeight + pad + border));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [flipped]);

  return { frontRef, backRef, style: height ? { minHeight: height } : undefined };
}
