"use client";

import type { TradeProposal } from "@qzips/core";
import Link from "next/link";
import { useMemo, useState } from "react";
import { plugin } from "@/lib/category";
import { userName } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { LikeCard } from "./LikeCard";

/**
 * Hinge-style likes. "Liked you" lists collectors who want to trade for one
 * of your bottles; each card shows the bottle you'd get and flips to its
 * data. Accepting opens a trade; passing removes the card.
 */
export function Likes() {
  const { viewerId, setViewerId, incomingLikes, answerLike, sentLikes, matches } = useStore();
  const [tab, setTab] = useState<"incoming" | "sent">("incoming");
  const [toast, setToast] = useState<string | null>(null);

  const matchedKeys = useMemo(() => new Set(matches.map((m) => m.proposal.key)), [matches]);
  const incoming = incomingLikes;
  const sent = sentLikes.filter((p) => !matchedKeys.has(p.key));
  const list = tab === "incoming" ? incoming : sent;

  const decide = (p: TradeProposal, d: "accept" | "pass") => {
    const err = answerLike(p, d);
    if (err) flash(err);
    else if (d === "accept") flash(`You accepted ${userName(p.them.userId)}'s like. Negotiate the details in Trades.`);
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
            <div className="subtle">Your inbox. Collectors who liked one of your {plugin.viz.itemNounPlural} show up here: accept to start negotiating in Trades, or pass.</div>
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
          <h2>{tab === "incoming" ? "No likes yet" : "Nothing pending"}</h2>
          <p className="muted">
            {tab === "incoming"
              ? <>When another collector likes one of your {plugin.viz.itemNounPlural}, it lands here for you to accept or pass. Meanwhile, explore in <Link href="/">Discover</Link>.</>
              : <>Like a {plugin.viz.itemNoun} in <Link href="/">Discover</Link>. Your like waits here until that collector accepts or passes.</>}
          </p>
        </section>
      ) : (
        <div className="like-grid">
          {list.map((p) => (
            <div key={p.key} className="like-item">
            <LikeCard
              proposal={p}
              viewerId={viewerId}
              direction={tab}
            />
            <div className="row like-item-actions">
              {
                tab === "incoming" ? (
                  <>
                    <button className="btn" onClick={() => decide(p, "pass")}>✕ Pass</button>
                    <button className="btn btn-primary" onClick={() => decide(p, "accept")}>♥ Accept</button>
                  </>
                ) : (
                  <>
                    <span className="subtle">Waiting for {userName(p.them.userId)}</span>
                    {/* Demo: every account is on this device, so you can answer as them. */}
                    <button className="btn" onClick={() => setViewerId(p.them.userId)} title={`Switch "Viewing as" to ${userName(p.them.userId)} to see and answer this like`}>
                      View as {userName(p.them.userId).split(" ")[0]}
                    </button>
                  </>
                )
              }
            </div>
            </div>
          ))}
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
