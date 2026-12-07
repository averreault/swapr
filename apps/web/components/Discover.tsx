"use client";

import { RECOMMENDATION_MODES, type TradeProposal } from "@qzips/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { MODE_COPY, plugin } from "@/lib/category";
import { feedFor, resolvedItemsOf, standoutsFor, userName } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { BottleArt } from "./BottleArt";
import { BrandLine, RatingLine } from "./Facts";
import { TradeInsight } from "./TradeInsight";
import { Swatch } from "./TradeParts";
import { TradePair } from "./TradePair";

const STATUS_SHORT = { "want-to-trade": "want to trade", "open-to-trade": "open", keep: "not available" } as const;

/**
 * Discover: browse suggested trades and pass or like the other collector's
 * bottle. A like shows up in Likes; only if they accept does the negotiation
 * open in Trades.
 */
export function Discover() {
  const { viewerId, mode, setMode, offerIds, toggleOffer, clearOffer, swiped, swipe, undo, canUndo, inventoryVersion, setNotice } = useStore();
  const mine = useMemo(() => resolvedItemsOf(viewerId), [viewerId, inventoryVersion]);

  const feed = useMemo(() => feedFor(viewerId, { mode, offerIds }), [viewerId, mode, offerIds, inventoryVersion]);
  const queue = feed.filter((p) => !swiped.has(p.key));
  // "We think you might love": 80%+ taste matches, not yet liked or passed.
  const allStandouts = useMemo(() => standoutsFor(viewerId, mode), [viewerId, mode, inventoryVersion]);
  const standouts = allStandouts.filter((p) => !swiped.has(p.key));
  // "See it" on a standout puts it in the main view until you decide on it.
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const focused = focusKey ? [...standouts, ...queue].find((p) => p.key === focusKey) : undefined;
  const current = focused ?? queue[0];
  const mainRef = useRef<HTMLDivElement>(null);

  const decideOn = (p: TradeProposal, d: "pass" | "like") => {
    const who = userName(p.them.userId);
    if (p.key === focusKey) setFocusKey(null);
    if (d === "pass") {
      swipe(p, "no");
      return;
    }
    const r = swipe(p, "yes", "bottle");
    if (r === "matched") setNotice(`${who} already liked this trade too: it's a match. Negotiate in Trades.`);
    else if (r === "pending") setNotice(`You liked ${who}'s ${p.them.gives.entry.name}. It's in Likes; if ${who} accepts, you'll negotiate in Trades.`);
  };
  const decide = (d: "pass" | "like") => current && decideOn(current, d);
  const seeIt = (p: TradeProposal) => {
    setFocusKey(p.key);
    requestAnimationFrame(() => mainRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea, summary")) return;
      if (e.key === "ArrowLeft") decide("pass");
      if (e.key === "ArrowRight") decide("like");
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
            <div className="row trade-with" style={{ marginTop: 6 }}>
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

      {standouts.length > 0 && (
        <section className="card standouts discover-main" aria-labelledby="standouts-title">
          <div className="standouts-head">
            <span className="standouts-spark" aria-hidden>✦</span>
            <div>
              <h2 id="standouts-title">We think you might love</h2>
              <div className="subtle">Bottles up for trade that are at least 80% similar to your taste.</div>
            </div>
          </div>
          <div className="standout-row">
            {standouts.map((p) => {
              const e = p.them.gives.entry;
              const viewing = current?.key === p.key;
              return (
                <article key={p.key} className={`standout${viewing ? " viewing" : ""}`}>
                  <Swatch entry={e}>
                    <span className="owner">from {userName(p.them.userId)}</span>
                    <div className="art"><BottleArt entry={e} fill={p.them.gives.item.fill} size={96} count={p.them.gives.item.size} /></div>
                  </Swatch>
                  <div className="standout-body">
                    <BrandLine entry={e} />
                    <h3>{e.name}</h3>
                    <RatingLine entry={e} />
                    <div className="subtle" style={{ marginTop: 4 }}>For your {p.me.gives.entry.name}</div>
                    <div className="row standout-actions">
                      <button className="btn btn-sm" onClick={() => seeIt(p)} aria-pressed={viewing}>{viewing ? "Viewing ↓" : "See it"}</button>
                      <button className="btn btn-sm btn-primary" onClick={() => decideOn(p, "like")}>♥ Like {plugin.viz.itemNoun}</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {current ? (
        <div className="stack discover-main" ref={mainRef} style={{ scrollMarginTop: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="subtle">
              {focused ? <><span className="standout-tag">✦ We think you might love</span> · </> : "Suggested trade with "}
              <b style={{ color: "var(--ink)" }}>{userName(current.them.userId)}</b> · {focused ? queue.length : queue.length - 1} more
              {focused && <> · <button className="link-btn" onClick={() => setFocusKey(null)}>Back to suggestions</button></>}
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
                <button className="btn btn-primary" onClick={() => decide("like")} aria-keyshortcuts="ArrowRight" title={`Tell ${userName(current.them.userId)} you're interested in this ${plugin.viz.itemNoun}`}>
                  ♥ Like {plugin.viz.itemNoun}
                </button>
              </>
            }
          />
          <div className="subtle" style={{ textAlign: "center", marginTop: -6 }}>
            Tap their {plugin.viz.itemNoun} for its scorecard · ← pass · → like
          </div>
          <TradeInsight key={`i-${current.key}`} proposal={current} viewerId={viewerId} />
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
