"use client";

import { useState } from "react";
import { plugin, ui, words } from "@/lib/category";
import { useItemRequests } from "@/lib/item-requests";
import { useStore } from "@/lib/store";
import { VERIFY_CONFIG } from "@/lib/verify-config";
import { shrinkForReview, type Photo } from "@/lib/vision";
import { PhotoPicker } from "./PhotoCheck";

const cfg = VERIFY_CONFIG[ui.id];

/**
 * "Not in our catalog?": tell our team what it is, with photos if you have
 * them (the scan's photos are passed in). They add it to the catalog, then
 * you can scan it onto your shelf.
 */
export function ItemRequestForm({ photos: initial = [], labelText, onDone, onCancel }: { photos?: Photo[]; labelText?: string; onDone: () => void; onCancel: () => void }) {
  const { viewerId, setNotice } = useStore();
  const { submit } = useItemRequests();
  const [brand, setBrand] = useState("");
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const [size, setSize] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Photo[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sizeOk = size.trim() === "" || (/^\d+$/.test(size.trim()) && Number(size) >= 1 && Number(size) <= 20_000);
  const invalid = !brand.trim() ? `${cfg.request.brand} is required` : !name.trim() ? `${cfg.request.name} is required` : !sizeOk ? "Bottle size must be a whole number of ml" : null;

  const send = async () => {
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      const small = await Promise.all(photos.map(shrinkForReview));
      const { notified } = await submit({
        userId: viewerId,
        brand: brand.trim(),
        name: name.trim(),
        detail: detail.trim() || undefined,
        sizeMl: size.trim() ? Number(size) : undefined,
        note: note.trim() || undefined,
        photos: small,
      });
      setNotice(`Request sent${notified ? " and our team has been notified" : ""}. Once it's in the catalog, scan it to add it to your ${words.shelf}.`);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div>
        <div className="eyebrow">Not in our catalog?</div>
        <p className="muted" style={{ margin: "2px 0 0" }}>
          Tell us which {words.product.toLowerCase()} it is and our team will add it. Then scan it onto your {words.shelf}.
          {labelText ? <> The scan read the label as “{labelText}”.</> : null}
        </p>
      </div>
      <div className="form-grid">
        <label className="field">{cfg.request.brand} *<input value={brand} maxLength={120} onChange={(e) => setBrand(e.target.value)} /></label>
        <label className="field wide">{cfg.request.name} *<input value={name} maxLength={160} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">{cfg.request.detail}<input value={detail} maxLength={60} placeholder={cfg.request.detailHint} onChange={(e) => setDetail(e.target.value)} /></label>
        <label className="field">Bottle size (ml)<input inputMode="numeric" value={size} placeholder={ui.id === "wine" ? "750" : "100"} onChange={(e) => setSize(e.target.value)} /></label>
      </div>
      <label className="field">
        Anything else (optional)
        <textarea className="input" rows={2} maxLength={2000} value={note} placeholder="e.g. a limited edition from 2019" onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="subtle">Photos help us find the exact {plugin.viz.itemNoun} (optional).</div>
      <PhotoPicker photos={photos} onChange={setPhotos} disabled={busy} />
      <div className="row">
        <button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send request"}</button>
        <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
        {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}</span>}
      </div>
    </div>
  );
}

const STATUS_COPY = {
  pending: { label: "⏳ Waiting", cls: "warn" },
  added: { label: "✓ Added", cls: "ok" },
  declined: { label: "✕ Not added", cls: "bad" },
} as const;

/** The viewer's requests and what the team said. */
export function MyItemRequests() {
  const { viewerId } = useStore();
  const { requests } = useItemRequests();
  const mine = requests.filter((r) => r.userId === viewerId);
  if (!mine.length) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="eyebrow">Your catalog requests</div>
      <ul className="request-list">
        {mine.map((r) => (
          <li key={r.id}>
            <span className={`check-pill ${STATUS_COPY[r.status].cls}`}>{STATUS_COPY[r.status].label}</span>{" "}
            <b>{r.brand} — {r.name}</b>{r.detail ? ` · ${r.detail}` : ""}
            <span className="subtle">
              {" "}· sent {new Date(r.createdAt).toLocaleDateString()}
              {r.status === "added" && ` · scan it to add it to your ${words.shelf}`}
              {r.teamNote && ` · “${r.teamNote}”`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
