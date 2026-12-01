"use client";

import { commission, type TradeEvent, type TradeState } from "@qzips/core";
import Link from "next/link";
import { useState } from "react";
import { plugin } from "@/lib/category";
import { userName } from "@/lib/engine";
import { useStore, type MatchRecord } from "@/lib/store";

const HAPPY_PATH: TradeState[] = ["matched", "negotiating", "agreed", "awaiting-inbound", "inspecting", "settling", "completed"];
const LABEL: Record<TradeState, string> = {
  matched: "Matched",
  negotiating: "Negotiate",
  agreed: "Agreed",
  "awaiting-inbound": "Ship to hub",
  inspecting: "Verify",
  settling: "Settle",
  completed: "Done",
  disputed: "Dispute",
  "no-deal": "No deal → sell",
  cancelled: "Cancelled",
};

/**
 * Demo console for the trade lifecycle. Buttons fire the same events the
 * real services would (carrier webhook, inspection screen, escrow).
 */
export function Trades() {
  const { matches, viewerId } = useStore();
  const mineOnly = matches.filter((m) => m.trade.partyA === viewerId || m.trade.partyB === viewerId);
  if (!mineOnly.length)
    return (
      <section className="card empty">
        <h2>No matches yet</h2>
        <p className="muted">Swipe right on a proposal in <Link href="/">Discover</Link>. When the other collector says yes too, the trade shows up here.</p>
      </section>
    );
  return <div className="stack">{mineOnly.map((m) => <TradeRow key={m.trade.id} m={m} />)}</div>;
}

function TradeRow({ m }: { m: MatchRecord }) {
  const { advance } = useStore();
  const [error, setError] = useState<string | null>(null);
  const { trade, proposal: p } = m;
  const fire = (e: TradeEvent) => setError(advance(trade.id, e));
  const other = p.them.userId;
  const offPath = !HAPPY_PATH.includes(trade.state);
  const idx = HAPPY_PATH.indexOf(trade.state);
  const fee = commission(Math.max(p.me.givesValue.estimate, p.them.givesValue.estimate), plugin.commission);

  const actions: { label: string; event: TradeEvent; primary?: boolean }[] = (() => {
    switch (trade.state) {
      case "matched":
        return [{ label: `Offer ${p.suggestedCash === 0 ? "straight swap" : p.suggestedCash > 0 ? `swap + $${p.suggestedCash}` : `swap, they add $${-p.suggestedCash}`}`, event: { type: "OFFER", by: trade.partyA, cash: p.suggestedCash }, primary: true }];
      case "negotiating":
        return [
          { label: `${userName(other)} accepts`, event: { type: "ACCEPT", by: other }, primary: true },
          { label: `${userName(other)} declines`, event: { type: "DECLINE", by: other } },
        ];
      case "agreed":
        return [{ label: "Create shipping labels", event: { type: "LABELS_CREATED" }, primary: true }];
      case "awaiting-inbound":
        return [trade.partyA, trade.partyB].filter((u) => !trade.received[u]).map((u) => ({ label: `Hub receives ${userName(u)}'s ${plugin.viz.itemNoun}`, event: { type: "RECEIVED", userId: u } as TradeEvent, primary: true }));
      case "inspecting":
        return [trade.partyA, trade.partyB].filter((u) => trade.inspection[u] === undefined).flatMap((u) => [
          { label: `${userName(u)}'s passes`, event: { type: "INSPECTED", userId: u, passed: true } as TradeEvent, primary: true },
          { label: `${userName(u)}'s fails`, event: { type: "INSPECTED", userId: u, passed: false } as TradeEvent },
        ]);
      case "settling":
        return [{ label: "Ship to new owners & release funds", event: { type: "DELIVERED" }, primary: true }];
      case "disputed":
        return [
          { label: "Renegotiate", event: { type: "RESOLVE_DISPUTE", outcome: "renegotiate" }, primary: true },
          { label: "Return both", event: { type: "RESOLVE_DISPUTE", outcome: "return" } },
        ];
      default:
        return [];
    }
  })();

  return (
    <section className="card">
      <div className="card-title">
        <div>
          <div className="eyebrow">With {userName(other)}</div>
          <h3>Your {p.me.gives.entry.name} ⇄ their {p.them.gives.entry.name}</h3>
        </div>
        <span className="subtle tabular">Fee ${Math.round(fee)} each · {trade.offer ? (trade.offer.cash === 0 ? "even swap" : `cash $${Math.abs(trade.offer.cash)}`) : "no offer yet"}</span>
      </div>
      <div className="steps" aria-label="Trade progress">
        {HAPPY_PATH.map((s, i) => (
          <span key={s} className="row" style={{ gap: 6 }}>
            {i > 0 && <span className="step-arrow">→</span>}
            <span className={`step ${s === trade.state ? "current" : !offPath && i < idx ? "done" : ""}`}>{i < idx && !offPath ? "✓ " : ""}{LABEL[s]}</span>
          </span>
        ))}
        {offPath && <><span className="step-arrow">⤷</span><span className={`step ${trade.state === "cancelled" ? "current" : "fail"}`}>{LABEL[trade.state]}</span></>}
      </div>
      {trade.state === "no-deal" && <p className="muted">No deal. Your {p.me.gives.entry.name} can go to the selling marketplace instead.</p>}
      {trade.state === "disputed" && <p className="muted">A bottle didn't match its listing (fill or authenticity). Nothing ships until this is resolved.</p>}
      {actions.length > 0 && (
        <div className="row" style={{ marginTop: 12 }}>
          {actions.map((a) => (
            <button key={a.label} className={`btn ${a.primary ? "btn-primary" : ""}`} onClick={() => fire(a.event)}>{a.label}</button>
          ))}
        </div>
      )}
      {error && <p className="subtle" style={{ color: "var(--bad)" }}>{error}</p>}
    </section>
  );
}
