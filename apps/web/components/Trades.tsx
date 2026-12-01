"use client";

import { RECOMMENDATION_MODES, type SuccessFunnel, type TradeEvent, type TradeProposal, type TradeState } from "@qzips/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MODE_COPY, plugin } from "@/lib/category";
import { resolvedItemsOf, userName } from "@/lib/engine";
import { likeKindOf, useStore, type MatchRecord } from "@/lib/store";
import { TradePair } from "./TradePair";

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
  "no-deal": "No deal",
  cancelled: "Cancelled",
};

const money = (v: number) => `$${Math.round(Math.abs(v))}`;
const round5 = (v: number) => Math.round(v / 5) * 5;

/**
 * The trade lifecycle. Your own moves (offer, counter, accept, decline) are
 * real buttons; the other collector's replies and the carrier, hub and escrow
 * steps are simulated with buttons that fire the same events the real
 * services would.
 */
export function Trades() {
  const { matches, viewerId } = useStore();
  const mineOnly = matches.filter((m) => m.trade.partyA === viewerId || m.trade.partyB === viewerId);
  // "No deal" stays up top: it still offers Back to matching.
  const done = (m: MatchRecord) => ["completed", "cancelled"].includes(m.trade.state);
  const active = mineOnly.filter((m) => !done(m));
  const past = mineOnly.filter(done);
  return (
    <div className="stack">
      {active.map((m) => <TradeRow key={m.trade.id} m={m} />)}
      {past.length > 0 && (
        <details className="card">
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Past trades · {past.length}</summary>
          <div className="stack" style={{ marginTop: 14 }}>
            {past.map((m) => <TradeRow key={m.trade.id} m={m} />)}
          </div>
        </details>
      )}
      {mineOnly.length ? null : (
        <section className="card empty">
          <h2>No trades yet</h2>
          <p className="muted">Like a {plugin.viz.itemNoun} or a trade in <Link href="/">Discover</Link>, or accept a like on <Link href="/likes">Likes</Link>. When both of you are in, the negotiation shows up here.</p>
        </section>
      )}
      <SuccessCard />
    </div>
  );
}

/** Trade Success Probability: of the trades people decided on, how many did both sides accept? */
function SuccessCard() {
  const { funnel, funnelByMode, storage, resetLocal } = useStore();
  const pct = (f: SuccessFunnel) => (f.decided ? `${Math.round(f.successRate * 100)}%` : "—");
  const steps: { label: string; value: number; hint: string }[] = [
    { label: "Decided", value: funnel.decided, hint: "Proposals someone swiped yes or no on" },
    { label: "Liked", value: funnel.liked, hint: "Of those, swiped yes" },
    { label: "Both said yes", value: funnel.matched, hint: "Matches: both collectors accepted the proposal" },
    { label: "Agreed", value: funnel.agreed, hint: "Negotiation reached a deal" },
    { label: "Completed", value: funnel.completed, hint: "Verified, shipped and settled" },
  ];
  return (
    <details className="card internal">
      <summary style={{ cursor: "pointer" }}>
        <span className="eyebrow">Team only · not shown to customers</span>
        <div style={{ fontWeight: 600 }}>Trade success metrics</div>
      </summary>
      <div className="card-title" style={{ marginTop: 12 }}>
        <div>
          <h3>Trade success: {pct(funnel)} of decided proposals matched</h3>
        </div>
        <span className="subtle">
          {storage === "supabase" ? "Saved to Supabase · all users" : storage === "browser" ? "Saved in this browser · all demo users" : "Loading…"}
          {resetLocal && (
            <>
              {" · "}
              <button
                className="btn btn-sm"
                onClick={() => {
                  if (window.confirm("Clear all swipes, trades and shelf edits saved in this browser?")) resetLocal();
                }}
              >
                Reset demo data
              </button>
            </>
          )}
        </span>
      </div>
      <div className="funnel">
        {steps.map((s) => (
          <div className="score" key={s.label} title={s.hint}>
            <b className="tabular">{s.value}</b>
            <span>{s.label}</span>
          </div>
        ))}
      </div>
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Mode</th><th>Decided</th><th>Both said yes</th><th>Success rate</th><th>Completed</th></tr></thead>
        <tbody>
          {RECOMMENDATION_MODES.map((m) => {
            const f = funnelByMode[m];
            return (
              <tr key={m}>
                <td>{MODE_COPY[m].label}</td>
                <td className="tabular">{f.decided}</td>
                <td className="tabular">{f.matched}</td>
                <td className="tabular">{pct(f)}</td>
                <td className="tabular">{f.completed}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="subtle" style={{ marginBottom: 0 }}>
        A successful recommendation is a trade both users accept. Every swipe is saved with its mode and score, so these
        outcomes can later be used to tune the matching weights.
      </p>
    </details>
  );
}

/** Cash amount + direction, from the viewer's point of view (positive = I pay). */
function CashInput({ value, onChange, otherName }: { value: number; onChange: (v: number) => void; otherName: string }) {
  const dir = value === 0 ? "even" : value > 0 ? "i-pay" : "they-pay";
  const amount = Math.abs(value);
  const set = (d: string, a: number) => onChange(d === "even" ? 0 : d === "i-pay" ? a : -a);
  return (
    <span className="row" style={{ gap: 6 }}>
      <select className="input" aria-label="Who adds cash" value={dir} onChange={(e) => set(e.target.value, amount || 5)}>
        <option value="even">Even swap</option>
        <option value="i-pay">I add cash</option>
        <option value="they-pay">{otherName} adds cash</option>
      </select>
      {dir !== "even" && (
        <label className="row" style={{ gap: 2 }}>
          $
          <input
            className="input input-sm"
            inputMode="numeric"
            aria-label="Cash amount"
            value={amount}
            onChange={(e) => {
              const n = Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9.]/g, "")) || 0));
              set(dir, n);
            }}
          />
        </label>
      )}
    </span>
  );
}

function TradeRow({ m }: { m: MatchRecord }) {
  const { advance, viewerId, setOffer, changeMyBottle } = useStore();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { trade, proposal: p } = m;

  // The proposal is stored from party A's side; flip it if the viewer is B.
  const meIsA = trade.partyA === viewerId;
  const mine = meIsA ? p.me : p.them;
  const theirs = meIsA ? p.them : p.me;
  const other = meIsA ? trade.partyB : trade.partyA;
  const otherName = userName(other);
  const toViewer = (cashAtoB: number) => (meIsA ? cashAtoB : -cashAtoB); // + = viewer pays
  const toAtoB = (viewerCash: number) => (meIsA ? viewerCash : -viewerCash);
  const suggested = toViewer(p.suggestedCash);
  const offerCash = trade.offer ? toViewer(trade.offer.cash) : null;
  const offerByMe = trade.offer?.by === viewerId;

  const [draft, setDraft] = useState<number>(offerCash ?? suggested);
  // A new offer or counter resets the input to it.
  useEffect(() => setDraft(offerCash ?? suggested), [offerCash, suggested]);
  const fire = (e: TradeEvent) => setError(advance(trade.id, e));

  const offPath = !HAPPY_PATH.includes(trade.state);
  const idx = HAPPY_PATH.indexOf(trade.state);
  const describe = (viewerCash: number, them = otherName) =>
    viewerCash === 0 ? "even swap" : viewerCash > 0 ? `you add ${money(viewerCash)}` : `${them} ${them === "they" ? "add" : "adds"} ${money(viewerCash)}`;

  // Simulated reply: they accept anything at least as good for them as the
  // value-balancing amount (within $5); otherwise they meet you halfway.
  const likelyAccept = offerCash !== null && offerCash >= suggested - 5;
  const counter = offerCash === null ? suggested : Math.max(offerCash + 5, round5((offerCash + suggested) / 2));

  const backToMatching = () => {
    setOffer([mine.gives.item.id]);
    router.push("/");
  };

  const negotiating = trade.state === "matched" || trade.state === "negotiating";
  // The pair as the viewer sees it (party B sees the stored proposal mirrored).
  const viewerSide: TradeProposal = meIsA ? p : { ...p, me: p.them, them: p.me, suggestedCash: -p.suggestedCash };

  const simActions: { label: string; event: TradeEvent; primary?: boolean }[] = (() => {
    switch (trade.state) {
      case "negotiating":
        if (!offerByMe) return [];
        return [
          { label: `${otherName} accepts`, event: { type: "ACCEPT", by: other }, primary: likelyAccept },
          ...(likelyAccept ? [] : [{ label: `${otherName} counters: ${describe(counter, "they")}`, event: { type: "OFFER", by: other, cash: toAtoB(counter) } as TradeEvent, primary: true }]),
          { label: `${otherName} declines`, event: { type: "DECLINE", by: other } },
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
          <div className="eyebrow">With {otherName}</div>
          <h3>Your {mine.gives.entry.name} ⇄ their {theirs.gives.entry.name}</h3>
        </div>
        <span className="subtle tabular">
          {likeKindOf(p) === "bottle" ? "Started from a bottle like · " : ""}
          {offerCash === null ? "no offer yet" : describe(offerCash)}
        </span>
      </div>
      <div style={{ margin: "12px 0" }}>
        <TradePair proposal={viewerSide} viewerId={viewerId} getLabel={`You get · from ${otherName}`} />
      </div>
      {trade.state === "matched" && (
        <MyBottlePicker
          current={mine.gives.item.id}
          otherName={otherName}
          onPick={(id) => setError(changeMyBottle(trade.id, id))}
        />
      )}
      <div className="steps" aria-label="Trade progress">
        {HAPPY_PATH.map((s, i) => (
          <span key={s} className="row" style={{ gap: 6 }}>
            {i > 0 && <span className="step-arrow">→</span>}
            <span className={`step ${s === trade.state ? "current" : !offPath && i < idx ? "done" : ""}`}>{i < idx && !offPath ? "✓ " : ""}{LABEL[s]}</span>
          </span>
        ))}
        {offPath && <><span className="step-arrow">⤷</span><span className={`step ${trade.state === "cancelled" ? "current" : "fail"}`}>{LABEL[trade.state]}</span></>}
      </div>

      {negotiating && (
        <div className="stack" style={{ gap: 10, marginTop: 12 }}>
          <div className="subtle">
            Suggested from the valuations: <b style={{ color: "var(--ink)" }}>{describe(suggested)}</b>
            {" "}(you give ~{money(mine.givesValue.estimate)}, you get ~{money(theirs.givesValue.estimate)})
          </div>
          {trade.offer && (
            <div className="banner">
              {offerByMe ? <>Your offer: <b>{describe(offerCash!)}</b>. Waiting for {otherName}.</> : <><b>{otherName}</b>'s offer: <b>{describe(offerCash!)}</b>.</>}
            </div>
          )}
          <div className="row">
            {trade.offer && !offerByMe && (
              <button className="btn btn-primary" onClick={() => fire({ type: "ACCEPT", by: viewerId })}>Accept {describe(offerCash!)}</button>
            )}
            <CashInput value={draft} onChange={setDraft} otherName={otherName} />
            <button
              className={`btn ${trade.offer && !offerByMe ? "" : "btn-primary"}`}
              onClick={() => fire({ type: "OFFER", by: viewerId, cash: toAtoB(draft) })}
              disabled={offerByMe && draft === offerCash}
            >
              {trade.offer ? (offerByMe ? "Change offer" : "Counter") : "Send offer"}
            </button>
            {trade.state === "negotiating" && (
              <button className="btn btn-danger" onClick={() => fire({ type: "DECLINE", by: viewerId })}>Decline</button>
            )}
          </div>
        </div>
      )}

      {trade.state === "no-deal" && (
        <div className="row" style={{ marginTop: 12 }}>
          <span className="muted">No deal. Find another trade for your {mine.gives.entry.name}, or list it for sale instead.</span>
          <button className="btn btn-primary" onClick={backToMatching}>Back to matching →</button>
        </div>
      )}
      {trade.state === "disputed" && <p className="muted">A bottle didn't match its listing (fill or authenticity). Nothing ships until this is resolved.</p>}

      {simActions.length > 0 && (
        <div style={{ marginTop: 12 }}>
          {trade.state === "negotiating" && (
            <div className="subtle" style={{ marginBottom: 6 }}>
              Simulate {otherName}'s reply ({likelyAccept ? "this offer is fair to them, so they'd likely accept" : "they'd likely ask for more"}):
            </div>
          )}
          <div className="row">
            {simActions.map((a) => (
              <button key={a.label} className={`btn ${a.primary ? "btn-primary" : ""}`} onClick={() => fire(a.event)}>{a.label}</button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="subtle" style={{ color: "var(--bad)" }}>{error}</p>}
    </section>
  );
}

/** Before any offer: choose which of your bottles to put in the trade. */
function MyBottlePicker({ current, otherName, onPick }: { current: string; otherName: string; onPick: (itemId: string) => void }) {
  const { viewerId } = useStore();
  const mine = resolvedItemsOf(viewerId);
  return (
    <label className="row" style={{ gap: 8, marginBottom: 4 }}>
      <span className="subtle">Offer {otherName}</span>
      <select className="input" value={current} onChange={(e) => onPick(e.target.value)} aria-label="Your bottle in this trade">
        {mine.map((r) => (
          <option key={r.item.id} value={r.item.id}>
            {r.entry.name} · {Math.round(r.item.fill * 100)}% of {r.item.size} {plugin.valuation.unit}
          </option>
        ))}
      </select>
    </label>
  );
}
