"use client";

import { RECOMMENDATION_MODES } from "@qzips/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { MODE_COPY, plugin } from "@/lib/category";
import { feedFor, resolvedItemsOf, userName } from "@/lib/engine";
import { useStore, type LikeKind } from "@/lib/store";
import { TradeInsight } from "./TradeInsight";
import { TradePair } from "./TradePair";

const STATUS_SHORT = { "want-to-trade": "want to trade", "open-to-trade": "open", keep: "not available" } as const;

/**
 * Discover: browse suggested trades. You can pass, like their bottle, or like
 * the exact trade. A like goes to the other collector; if they accept, the
 * negotiation opens in Trades.
 */
export function Discover() {
  const { viewerId, mode, setMode, offerIds, toggleOffer, clearOffer, swiped, swipe, undo, canUndo, inventoryVersion, setNotice } = useStore();
  const mine = useMemo(() => resolvedItemsOf(viewerId), [viewerId, inventoryVersion]);

  const feed = useMemo(() => feedFor(viewerId, { mode, offerIds }), [viewerId, mode, offerIds, inventoryVersion]);
  const queue = feed.filter((p) => !swiped.has(p.key));
  const current = queue[0];

  const decide = (d: "pass" | LikeKind) => {
    if (!current) return;
    const who = userName(current.them.userId);
    if (d === "pass") {
      swipe(current, "no");
      return;
    }
    swipe(current, "yes", d);
    setNotice(
      d === "bottle"
        ? `You liked ${who}'s ${current.them.gives.entry.name}. If ${who} accepts, you'll negotiate in Trades.`
        : `You liked this trade with ${who}. If ${who} accepts, you'll negotiate in Trades.`,
    );
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea, summary")) return;
      if (e.key === "ArrowLeft") decide("pass");
      if (e.key === "ArrowRight") decide("trade");
      if (e.key === "ArrowUp") decide("bottle");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <section className="card" style={{ marginBottom: 20 }}>
        <div className="grid-2" style={{ alignItems: "center" }}>
          <div>
            <div className="eyebrow">Trade with</div>
            <div className="row" style={{ marginTop: 6 }}>
              <button className="chip" aria-pressed={offerIds.length === 0} onClick={clearOffer}>
                Any
              </button>
              <BottleSelect
                label={offerIds.length ? `Select · ${offerIds.length}` : "Select"}
                selected={offerIds.length > 0}
              >
                {mine.map((r) => (
                  <label key={r.item.id} className="select-row">
                    <input type="checkbox" checked={offerIds.includes(r.item.id)} onChange={() => toggleOffer(r.item.id)} />
                    <span>
                      <b>{r.entry.name}</b>
                      <span className="subtle"> · {r.entry.brand} · {STATUS_SHORT[r.item.availability]}</span>
                    </span>
                  </label>
                ))}
              </BottleSelect>
              {offerIds.length > 0 && (
                <span className="subtle">
                  {mine.filter((r) => offerIds.includes(r.item.id)).map((r) => r.entry.name).join(", ")}
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="eyebrow">Recommendation mode</div>
            <div className="modes" role="radiogroup" aria-label="Recommendation mode" style={{ marginTop: 6 }}>
              {RECOMMENDATION_MODES.map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} className="mode" onClick={() => setMode(m)}>
                  <b>{MODE_COPY[m].label}</b>
                  <span>{MODE_COPY[m].goal}</span>
                </button>
              ))}
            </div>
            <div className="subtle" style={{ marginTop: 6 }}>{MODE_COPY[mode].detail}</div>
          </div>
        </div>
      </section>

      {current ? (
        <div className="stack discover-main">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="subtle">
              Suggested trade with <b style={{ color: "var(--ink)" }}>{userName(current.them.userId)}</b> · {queue.length - 1} more
            </span>
            <button className="btn btn-sm" onClick={undo} disabled={!canUndo}>↶ Undo</button>
          </div>
          <TradePair
            key={current.key}
            proposal={current}
            viewerId={viewerId}
            actions={
              <>
                <button className="btn" onClick={() => decide("pass")} aria-keyshortcuts="ArrowLeft">✕ Pass</button>
                <button className="btn btn-like" onClick={() => decide("bottle")} aria-keyshortcuts="ArrowUp" title={`Tell ${userName(current.them.userId)} you're interested in this ${plugin.viz.itemNoun}; you can agree on what you give later`}>
                  ♡ Like {plugin.viz.itemNoun}
                </button>
                <button className="btn btn-primary" onClick={() => decide("trade")} aria-keyshortcuts="ArrowRight" title="Like this exact trade">
                  ♥ Like trade
                </button>
              </>
            }
          />
          <div className="subtle" style={{ textAlign: "center", marginTop: -6 }}>
            Tap their {plugin.viz.itemNoun} for its scorecard · ← pass · ↑ like {plugin.viz.itemNoun} · → like trade
          </div>
          <TradeInsight key={`i-${current.key}`} proposal={current} viewerId={viewerId} collapsible />
        </div>
      ) : (
        <section className="card empty">
          <h2>You're all caught up</h2>
          <p className="muted">Try another mode, select different {plugin.viz.itemNounPlural}, or undo a pass.</p>
          <button className="btn" onClick={undo} disabled={!canUndo}>↶ Undo last</button>
        </section>
      )}
    </>
  );
}

/** A small dropdown for picking bottles (closes on outside click or Escape). */
function BottleSelect({ label, selected, children }: { label: string; selected: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node)) d.open = false;
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details className="bottle-select" ref={ref}>
      <summary className="chip" aria-pressed={selected}>{label} ▾</summary>
      <div className="select-pop" role="group" aria-label={`Choose ${plugin.viz.itemNounPlural} to trade`}>
        {children}
      </div>
    </details>
  );
}
