"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { CATEGORIES, switchCategory } from "@/lib/categories";
import { ui } from "@/lib/category";

/**
 * The logo: "<word> swapr". The category word ("scent", "wine") is a menu that
 * swaps the whole app to another market; "swapr" goes home.
 */
export function CategorySwitcher() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && ref.current?.contains(e.target as Node)) return;
      ref.current?.removeAttribute("open");
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  return (
    <span className="brand">
      <details className="brand-switch" ref={ref}>
        <summary className="brand-scent" aria-label={`${ui.words.logo}: switch market`}>
          {ui.words.logo}
          <span className="brand-caret" aria-hidden>▾</span>
        </summary>
        <div className="brand-menu" role="menu" aria-label="Choose a market">
          <div className="eyebrow" style={{ padding: "4px 10px 6px" }}>Swap a different market</div>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="menuitemradio"
              aria-checked={c.id === ui.id}
              className={`brand-option ${c.id}`}
              onClick={() => (c.id === ui.id ? ref.current?.removeAttribute("open") : switchCategory(c.id))}
            >
              <span className="brand-option-name"><b>{c.word}</b> swapr</span>
              <span className="subtle">{c.tagline}</span>
              {c.id === ui.id && <span className="brand-option-check" aria-hidden>✓</span>}
            </button>
          ))}
        </div>
      </details>{" "}
      <Link href="/" className="brand-home" aria-label={`${ui.words.logo} swapr, home`}>swapr</Link>
    </span>
  );
}
