"use client";

import { useState } from "react";
import { amountText, itemSubtitle, plugin, words } from "@/lib/category";
import { entries, itemsOf, userName } from "@/lib/engine";
import type { ItemRequest } from "@/lib/item-request-types";
import { useItemRequests } from "@/lib/item-requests";
import type { BottleReview } from "@/lib/review-types";
import { useReviews } from "@/lib/reviews";
import { CheckReport } from "./PhotoCheck";

/**
 * Our team's queue: listings a seller's scan couldn't verify on its own. A
 * person looks at the photos and approves or rejects what's listed.
 *
 * Demo only: there's no login, so anyone can open this page.
 */
export function TeamReview() {
  const { reviews, storage, error } = useReviews();
  const { requests, error: reqError } = useItemRequests();
  const [kind, setKind] = useState<"verify" | "requests">("verify");
  const [tab, setTab] = useState<"pending" | "decided">("pending");
  const byAge = <T extends { createdAt: string }>(a: T, b: T) => a.createdAt.localeCompare(b.createdAt);
  const byDecision = <T extends { decidedAt?: string }>(a: T, b: T) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? "");
  const pending = reviews.filter((r) => r.status === "pending").sort(byAge);
  const decided = reviews.filter((r) => r.status !== "pending").sort(byDecision);
  const reqPending = requests.filter((r) => r.status === "pending").sort(byAge);
  const reqDecided = requests.filter((r) => r.status !== "pending").sort(byDecision);
  const shownPending = kind === "verify" ? pending.length : reqPending.length;
  const shownDecided = kind === "verify" ? decided.length : reqDecided.length;

  return (
    <div className="stack">
      <section className="card">
        <div className="eyebrow">Team only</div>
        <h1>Team review</h1>
        <div className="row" style={{ marginTop: 10 }} role="tablist" aria-label="Queue">
          <button role="tab" aria-selected={kind === "verify"} className={`btn ${kind === "verify" ? "btn-primary" : ""}`} onClick={() => setKind("verify")}>
            {plugin.viz.itemNounPlural[0]!.toUpperCase() + plugin.viz.itemNounPlural.slice(1)} to verify ({pending.length})
          </button>
          <button role="tab" aria-selected={kind === "requests"} className={`btn ${kind === "requests" ? "btn-primary" : ""}`} onClick={() => setKind("requests")}>
            New {words.product.toLowerCase()} requests ({reqPending.length})
          </button>
        </div>
        <p className="muted" style={{ margin: "10px 0 0" }}>
          {kind === "verify"
            ? <>{plugin.viz.itemNounPlural[0]!.toUpperCase() + plugin.viz.itemNounPlural.slice(1)} whose photo scan couldn't confirm the right {plugin.viz.itemNoun} with the amount listed, or that couldn't be scanned. Check the photos and approve or reject the listing; the seller sees the result on their {words.shelf}.</>
            : <>Collectors asking for a {words.product.toLowerCase()} that isn't in the catalog. Add it to the catalog (data/*.csv, then npm run data), then mark it added; the collector sees the answer on their {words.shelf}.</>}
        </p>
        <p className="subtle" style={{ margin: "6px 0 0" }}>
          {storage === "supabase" ? "Saved to Supabase: everyone sees this queue." : storage === "browser" ? "Saved in this browser (no Supabase): only what was sent from here shows up." : "Loading…"} There's no login yet, so anyone who can open the app can open this page.
        </p>
        {(error || reqError) && <div className="banner bad" style={{ marginTop: 8 }}>{error ?? reqError}</div>}
        <div className="row" style={{ marginTop: 12 }} role="tablist" aria-label="Status">
          <button role="tab" aria-selected={tab === "pending"} className={`btn btn-sm ${tab === "pending" ? "btn-primary" : ""}`} onClick={() => setTab("pending")}>Waiting ({shownPending})</button>
          <button role="tab" aria-selected={tab === "decided"} className={`btn btn-sm ${tab === "decided" ? "btn-primary" : ""}`} onClick={() => setTab("decided")}>Decided ({shownDecided})</button>
        </div>
      </section>

      {kind === "verify" ? (
        (tab === "pending" ? pending : decided).length === 0 ? (
          <section className="card subtle">{tab === "pending" ? "Nothing waiting. Listings the scan can't verify show up here." : "No decisions yet."}</section>
        ) : (
          (tab === "pending" ? pending : decided).map((r) => <ReviewCard key={r.id} review={r} />)
        )
      ) : (tab === "pending" ? reqPending : reqDecided).length === 0 ? (
        <section className="card subtle">{tab === "pending" ? "No requests waiting." : "No answers yet."}</section>
      ) : (
        (tab === "pending" ? reqPending : reqDecided).map((r) => <RequestCard key={r.id} request={r} />)
      )}
    </div>
  );
}

function RequestCard({ request: r }: { request: ItemRequest }) {
  const { decide } = useItemRequests();
  const [teamNote, setTeamNote] = useState(r.teamNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const act = async (status: "added" | "declined") => {
    setBusy(true);
    setError(null);
    try {
      await decide(r.id, status, teamNote.trim());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card review-card">
      <div className="card-title">
        <div>
          <div className="eyebrow">{userName(r.userId)} · sent {new Date(r.createdAt).toLocaleString()}</div>
          <h3 style={{ margin: "2px 0" }}>{r.brand} — {r.name}</h3>
          <div className="subtle">{[r.detail, r.sizeMl ? `${r.sizeMl} ml` : ""].filter(Boolean).join(" · ") || "No other details"}</div>
        </div>
        {r.status !== "pending" && (
          <span className={`check-pill ${r.status === "added" ? "ok" : "bad"}`}>{r.status === "added" ? "✓ Added" : "✕ Not added"} {r.decidedAt ? new Date(r.decidedAt).toLocaleDateString() : ""}</span>
        )}
      </div>
      {r.note && <div><b>Note</b><div className="muted">“{r.note}”</div></div>}
      {r.photos.length > 0 && (
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          {r.photos.map((p, i) => (
            <button key={i} type="button" className={`review-photo ${zoom === i ? "zoomed" : ""}`} onClick={() => setZoom(zoom === i ? null : i)} aria-label={`Photo ${i + 1}${zoom === i ? ", shrink" : ", enlarge"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`data:image/jpeg;base64,${p}`} alt={`Collector's photo ${i + 1}`} />
            </button>
          ))}
        </div>
      )}
      {r.status === "pending" ? (
        <div className="stack" style={{ gap: 8, marginTop: 12 }}>
          <label className="field">
            Note for the collector (optional)
            <textarea className="input" rows={2} value={teamNote} onChange={(e) => setTeamNote(e.target.value)} placeholder="e.g. added as the 2019 EDP; scan it again to add it" disabled={busy} />
          </label>
          <div className="row">
            <button className="btn btn-primary" onClick={() => act("added")} disabled={busy}>✓ Added to the catalog</button>
            <button className="btn btn-danger" onClick={() => act("declined")} disabled={busy}>✕ Decline</button>
            {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}</span>}
          </div>
        </div>
      ) : (
        r.teamNote && <div className="subtle" style={{ marginTop: 8 }}>Team note: “{r.teamNote}”</div>
      )}
    </section>
  );
}

function ReviewCard({ review: r }: { review: BottleReview }) {
  const { decide } = useReviews();
  const [teamNote, setTeamNote] = useState(r.teamNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const entry = entries.find((e) => e.id === r.listing.catalogId);
  const now = itemsOf(r.ownerId).find((i) => i.id === r.itemId);
  const changed = now && (now.catalogId !== r.listing.catalogId || now.size !== r.listing.size || Math.abs(now.fill - r.listing.fill) >= 0.005);
  const scanSaw = r.check?.mode === "identify" && r.check.catalogId && r.check.catalogId !== r.listing.catalogId ? entries.find((e) => e.id === r.check!.catalogId) : undefined;

  const act = async (status: "approved" | "rejected") => {
    setBusy(true);
    setError(null);
    try {
      await decide(r.id, status, teamNote.trim());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card review-card">
      <div className="card-title">
        <div>
          <div className="eyebrow">{userName(r.ownerId)} · sent {new Date(r.createdAt).toLocaleString()}</div>
          <h3 style={{ margin: "2px 0" }}>{r.title}</h3>
          <div className="subtle">
            {entry ? itemSubtitle(entry.meta) + " · " : ""}Listed as <b style={{ color: "var(--ink)" }}>{amountText(r.listing)}</b>
          </div>
        </div>
        {r.status !== "pending" && (
          <span className={`check-pill ${r.status === "approved" ? "ok" : "bad"}`}>{r.status === "approved" ? "✓ Approved" : "✕ Rejected"} {r.decidedAt ? new Date(r.decidedAt).toLocaleDateString() : ""}</span>
        )}
      </div>

      {!now && <div className="banner">The seller has since removed this {plugin.viz.itemNoun}.</div>}
      {changed && <div className="banner">The seller has changed this listing since (now {amountText(now)}). A decision applies only to what was listed when they sent it.</div>}

      <div className="review-grid">
        <div>
          {r.photos.length ? (
            <div className="row" style={{ gap: 8 }}>
              {r.photos.map((p, i) => (
                <button key={i} type="button" className={`review-photo ${zoom === i ? "zoomed" : ""}`} onClick={() => setZoom(zoom === i ? null : i)} aria-label={`Photo ${i + 1}${zoom === i ? ", shrink" : ", enlarge"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`data:image/jpeg;base64,${p}`} alt={`Seller's photo ${i + 1}`} />
                </button>
              ))}
            </div>
          ) : (
            <div className="subtle">No photos were sent.</div>
          )}
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <div>
            <b>Why it needs a person</b>
            <ul className="check-flags">{r.reasons.map((x) => <li key={x} className="warning">{x}</li>)}</ul>
          </div>
          {scanSaw && <div className="subtle">The scan thought it was <b style={{ color: "var(--ink)" }}>{scanSaw.brand} — {scanSaw.name}</b>.</div>}
          {r.sellerNote && <div><b>Seller's note</b><div className="muted">“{r.sellerNote}”</div></div>}
          {r.check ? <CheckReport check={r.check} /> : <div className="subtle">No photo scan ran.</div>}
        </div>
      </div>

      {r.status === "pending" ? (
        <div className="stack" style={{ gap: 8, marginTop: 12 }}>
          <label className="field">
            Note for the seller (shown if you reject)
            <textarea className="input" rows={2} value={teamNote} onChange={(e) => setTeamNote(e.target.value)} placeholder="e.g. the fill line looks closer to 50%; please update the listing or send a side photo" disabled={busy} />
          </label>
          <div className="row">
            <button className="btn btn-primary" onClick={() => act("approved")} disabled={busy}>✓ Approve: right {plugin.viz.itemNoun}, right amount</button>
            <button className="btn btn-danger" onClick={() => act("rejected")} disabled={busy}>✕ Reject</button>
            {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}</span>}
          </div>
        </div>
      ) : (
        r.teamNote && <div className="subtle" style={{ marginTop: 8 }}>Team note: “{r.teamNote}”</div>
      )}
    </section>
  );
}
