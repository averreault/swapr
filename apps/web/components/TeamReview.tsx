"use client";

import { useState } from "react";
import { amountText, itemSubtitle, plugin, words } from "@/lib/category";
import { entries, itemsOf, userName } from "@/lib/engine";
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
  const [tab, setTab] = useState<"pending" | "decided">("pending");
  const pending = reviews.filter((r) => r.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const decided = reviews.filter((r) => r.status !== "pending").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  const list = tab === "pending" ? pending : decided;

  return (
    <div className="stack">
      <section className="card">
        <div className="eyebrow">Team only</div>
        <h1>Verification queue</h1>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          {plugin.viz.itemNounPlural[0]!.toUpperCase() + plugin.viz.itemNounPlural.slice(1)} whose photo scan couldn't confirm the right {plugin.viz.itemNoun} with the amount listed, or that couldn't be scanned. Check the photos and approve or reject the listing; the seller sees the result on their {words.shelf}.
        </p>
        <p className="subtle" style={{ margin: "6px 0 0" }}>
          {storage === "supabase" ? "Saved to Supabase: everyone sees this queue." : storage === "browser" ? "Saved in this browser (no Supabase): only reviews sent from here show up." : "Loading…"} There's no login yet, so anyone who can open the app can open this page.
        </p>
        {error && <div className="banner bad" style={{ marginTop: 8 }}>{error}</div>}
        <div className="row" style={{ marginTop: 12 }} role="tablist">
          <button role="tab" aria-selected={tab === "pending"} className={`btn btn-sm ${tab === "pending" ? "btn-primary" : ""}`} onClick={() => setTab("pending")}>Waiting ({pending.length})</button>
          <button role="tab" aria-selected={tab === "decided"} className={`btn btn-sm ${tab === "decided" ? "btn-primary" : ""}`} onClick={() => setTab("decided")}>Decided ({decided.length})</button>
        </div>
      </section>

      {list.length === 0 ? (
        <section className="card subtle">{tab === "pending" ? "Nothing waiting. Listings the scan can't verify show up here." : "No decisions yet."}</section>
      ) : (
        list.map((r) => <ReviewCard key={r.id} review={r} />)
      )}
    </div>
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
