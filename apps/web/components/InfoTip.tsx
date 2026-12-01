"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Small "i" button that explains a score or chart. Opens on hover, keyboard
 * focus or tap; closes on leave, blur, Escape or a second tap. Renders in a
 * portal so card edges and flipped (3D-transformed) faces can't clip it.
 */
export function InfoTip({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const width = wide ? 340 : 260;

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const margin = 12;
    const w = Math.min(width, window.innerWidth - margin * 2);
    const left = Math.min(Math.max(margin, r.left + r.width / 2 - w / 2), window.innerWidth - w - margin);
    // Open on a side that has room. If neither does, use the roomier side and
    // cap the height (it scrolls), so the popover never covers its button.
    const h = pop.current?.scrollHeight ?? 0;
    const spaceAbove = r.top - 8 - margin;
    const spaceBelow = window.innerHeight - r.bottom - 8 - margin;
    const preferAbove = r.top > window.innerHeight * 0.45;
    const above =
      h <= spaceAbove && (preferAbove || h > spaceBelow) ? true
      : h <= spaceBelow ? false
      : spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, above ? spaceAbove : spaceBelow);
    const shown = Math.min(h, maxHeight);
    setPos({ left, top: above ? r.top - 8 - shown : r.bottom + 8, maxHeight });
  }, [width]);

  useLayoutEffect(() => {
    if (!open) return setPos(null);
    place();
  }, [open, place]);
  // Second pass once the popover exists and has a measurable height.
  useLayoutEffect(() => {
    if (open && pos && pop.current && pop.current.dataset.measured !== "1") {
      pop.current.dataset.measured = "1";
      place();
    }
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(false), setPinned(false));
    const reflow = () => place();
    const outside = (e: PointerEvent) => {
      if (!btn.current?.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    window.addEventListener("keydown", close);
    window.addEventListener("scroll", reflow, true);
    window.addEventListener("resize", reflow);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("scroll", reflow, true);
      window.removeEventListener("resize", reflow);
      window.removeEventListener("pointerdown", outside);
    };
  }, [open, place]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="info-btn"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          // Tap/click pins it open (touch has no hover); a second click closes.
          if (pinned) {
            setPinned(false);
            setOpen(false);
          } else {
            setPinned(true);
            setOpen(true);
          }
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => !pinned && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => !pinned && setOpen(false)}
      >
        i
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            id={id}
            role="tooltip"
            className="info-pop"
            style={{
              left: pos?.left ?? 0,
              top: pos?.top ?? 0,
              width: `min(${width}px, calc(100vw - 24px))`,
              maxHeight: pos?.maxHeight,
              visibility: pos ? "visible" : "hidden",
            }}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
