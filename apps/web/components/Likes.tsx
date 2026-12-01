"use client";

import type { TradeProposal } from "@qzips/core";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { MODE_COPY } from "@/lib/category";
import { incomingLikesFor, userName } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { LikeCard } from "./LikeCard";
import { TradeInsight } from "./TradeInsight";

/**
 * Hinge-style likes. "Liked you" lists collectors who want to trade for one
 * of your bottles; each card shows the bottle you'd get and flips to its
 * data. Matching opens a trade; passing removes the card.
 */
export function Likes() {
  const { viewerId, mode, swiped, swipe, sentLikes, matches, inventoryVersion } = useStore();
  const [tab, setTab] = useState<"incoming" | "sent">("incoming");
  const [detail, setDetail] = useState<TradeProposal | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const matchedKeys = useMemo(() => new Set(matches.map((m) => m.proposal.key)), [matches]);
  const incoming = useMemo(() => incomingLikesFor(viewerId, { mode }), [viewerId, mode, inventoryVersion]).filter(
    (p) => !swiped.has(p.key) && !matchedKeys.has(p.key),
  );
  const sent = sentLikes.filter((p) => !matchedKeys.has(p.key));
  const list = tab === "incoming" ? incoming : sent;

  useEffect(() => setDetail(null), [viewerId, tab]);
  useEffect(() => {
    if (detail) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [detail]);

  const decide = (p: TradeProposal, d: "yes" | "no") => {
    const r = swipe(p, d);
    if (detail?.key === p.key) setDetail(null);
    if (r === "match") flash(`It's a match with ${userName(p.them.userId)}! Find it in Trades.`);
  };
  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2600);
  };

  return (
    <div className="stack">
      <section className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <h1>Likes</h1>
            <div className="subtle">Tap a card to flip it and see how the bottle fits your shelf. Scores follow your {MODE_COPY[mode].label} mode from Discover.</div>
          </div>
          <div className="modes tabs" role="tablist" aria-label="Likes">
            <button role="tab" className="mode" aria-checked={tab === "incoming"} aria-selected={tab === "incoming"} onClick={() => setTab("incoming")}>
              <b>Liked you · {incoming.length}</b>
            </button>
            <button role="tab" className="mode" aria-checked={tab === "sent"} aria-selected={tab === "sent"} onClick={() => setTab("sent")}>
              <b>You liked · {sent.length}</b>
            </button>
          </div>
        </div>
      </section>

      {list.length === 0 ? (
        <section className="card empty">
          <h2>{tab === "incoming" ? "No new likes" : "Nothing pending"}</h2>
          <p className="muted">
            {tab === "incoming"
              ? "Mark more bottles as open to trade, or check back later."
              : <>Swipe right in <Link href="/">Discover</Link>. Likes that haven't matched yet wait here.</>}
          </p>
        </section>
      ) : (
        <div className="like-grid">
          {list.map((p) => (
            <LikeCard
              key={p.key}
              proposal={p}
              viewerId={viewerId}
              direction={tab}
              actions={
                tab === "incoming" ? (
                  <>
                    <button className="btn" onClick={() => decide(p, "no")}>✕ Pass</button>
                    <button className="btn" onClick={() => setDetail(p)}>Details</button>
                    <button className="btn btn-primary" onClick={() => decide(p, "yes")}>♥ Match</button>
                  </>
                ) : (
                  <>
                    <span className="subtle">Waiting for {userName(p.them.userId)}</span>
                    <button className="btn" onClick={() => setDetail(p)}>Details</button>
                  </>
                )
              }
            />
          ))}
        </div>
      )}

      {detail && (
        <div ref={detailRef} style={{ scrollMarginTop: 12 }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <h2>Full breakdown</h2>
            <button className="btn" onClick={() => setDetail(null)}>Close</button>
          </div>
          <TradeInsight proposal={detail} viewerId={viewerId} />
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
