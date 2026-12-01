"use client";

import { useEffect, useMemo, useState } from "react";
import { RECOMMENDATION_MODES } from "@qzips/core";
import { MODE_COPY, plugin } from "@/lib/category";
import { feedFor, resolvedItemsOf, userName } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { TradePair } from "./TradePair";
import { TradeInsight } from "./TradeInsight";

export function Discover() {
  const { viewerId, mode, setMode, offerIds, toggleOffer, clearOffer, swiped, swipe, undo, canUndo, inventoryVersion } = useStore();
  const [toast, setToast] = useState<string | null>(null);
  const mine = useMemo(() => resolvedItemsOf(viewerId), [viewerId, inventoryVersion]);
  const tradeable = mine.filter((r) => r.item.availability !== "keep");

  const feed = useMemo(() => feedFor(viewerId, { mode, offerIds }), [viewerId, mode, offerIds, inventoryVersion]);
  const queue = feed.filter((p) => !swiped.has(p.key));
  const current = queue[0];

  const decide = (d: "yes" | "no") => {
    if (!current) return;
    const r = swipe(current, d);
    if (r === "match") flash(`It's a match! ${userName(current.them.userId)} wants your ${current.me.gives.entry.name} too.`);
    else if (r === "pending") flash(`Sent. We'll tell you if ${userName(current.them.userId)} says yes.`);
  };
  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === "ArrowRight") decide("yes");
      if (e.key === "ArrowLeft") decide("no");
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
                Any {plugin.viz.itemNoun} I'd trade
              </button>
              {tradeable.map((r) => (
                <button key={r.item.id} className="chip" aria-pressed={offerIds.includes(r.item.id)} onClick={() => toggleOffer(r.item.id)}>
                  {r.entry.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="eyebrow">Recommendation mode</div>
            <div className="modes" role="radiogroup" aria-label="Recommendation mode" style={{ marginTop: 6 }}>
              {RECOMMENDATION_MODES.map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={mode === m}
                  className="mode"
                  onClick={() => setMode(m)}
                >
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
              Trade with <b style={{ color: "var(--ink)" }}>{userName(current.them.userId)}</b> · {queue.length - 1} more {queue.length === 2 ? "proposal" : "proposals"}
            </span>
            <button className="btn btn-sm" onClick={undo} disabled={!canUndo}>↶ Undo</button>
          </div>
          <TradePair key={current.key} proposal={current} viewerId={viewerId} onDecide={decide} />
          <TradeInsight key={`i-${current.key}`} proposal={current} viewerId={viewerId} collapsible />
        </div>
      ) : (
        <section className="card empty">
          <h2>You're all caught up</h2>
          <p className="muted">Try another mode, offer different {plugin.viz.itemNounPlural}, or undo a pass.</p>
          <button className="btn" onClick={undo} disabled={!canUndo}>↶ Undo last</button>
        </section>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
