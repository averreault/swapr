"use client";

import { assessInspection, fillFromWeight, type CatalogEntry, type OwnedItem, type PhotoCheck } from "@qzips/core";
import { useState } from "react";
import { amountText, plugin, ui, words } from "@/lib/category";
import { userName } from "@/lib/engine";
import { VERIFY_CONFIG } from "@/lib/verify-config";
import { bottleStatus, useReviews } from "@/lib/reviews";
import { runPhotoCheck, useListingChecks, type Photo } from "@/lib/vision";
import { CheckPill, CheckReport, PhotoPicker } from "./PhotoCheck";
import { VerifyPill } from "./Verification";

const cfg = VERIFY_CONFIG[ui.id];

/** Digits and at most one decimal point. */
const decimal = (v: string) => {
  const [whole, ...rest] = v.replace(/[^0-9.]/g, "").split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole!;
};

const REC_COPY = {
  pass: { label: "Recommend pass", cls: "ok" },
  fail: { label: "Recommend fail", cls: "bad" },
  "look-closer": { label: "Look closer before deciding", cls: "warn" },
} as const;

/**
 * The hub inspector's view of one party's item: the seller's listing check,
 * a fresh photo check, the scale, and a recommendation. The inspector decides.
 */
export function HubInspection({ ownerId, item, entry, onDecide }: { ownerId: string; item: OwnedItem; entry: CatalogEntry; onDecide: (passed: boolean) => void }) {
  const { checks } = useListingChecks();
  const listing = checks[item.id];
  const { reviews } = useReviews();
  const status = bottleStatus(item, listing, reviews);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [hub, setHub] = useState<PhotoCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gross, setGross] = useState("");
  const [empty, setEmpty] = useState("");

  const scale = cfg.scale ? fillFromWeight({ grossG: Number(gross), emptyG: Number(empty), density: cfg.scale.density }, item.size) : null;
  const overFull = !!scale && scale.ml > item.size * 1.05;
  // Wine lots: did the photos show every bottle? Fragrance: does the label match the size?
  const counted = !cfg.scale && hub?.sizeEstimate !== undefined ? Math.floor(hub.sizeEstimate) : null;
  const sizeIssue =
    counted !== null && counted < item.size ? `The photos show ${counted} of ${item.size} bottles`
    : cfg.scale && hub?.sizeEstimate !== undefined && Math.abs(hub.sizeEstimate - item.size) > item.size * 0.1 ? `The label shows ${hub.sizeEstimate} ml, listed as ${item.size} ml`
    : undefined;
  const assessment = assessInspection(item.fill, { photo: hub ?? undefined, scaleFill: scale?.fill, scaleOverFull: overFull, sizeIssue }, plugin.valuation);
  const rec = REC_COPY[assessment.recommendation];

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setHub(await runPhotoCheck({ mode: "inspect", stage: "hub", catalogId: entry.id, declared: { size: item.size, fill: item.fill }, photos }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hub-inspection">
      <div className="card-title" style={{ marginBottom: 6 }}>
        <div>
          <div className="eyebrow">Hub inspection · {userName(ownerId)}'s {plugin.viz.itemNoun}</div>
          <h4 style={{ margin: 0 }}>{entry.brand} — {entry.name}</h4>
          <div className="subtle">Listed as {amountText(item)}</div>
        </div>
        <span className="subtle" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
          <span>Listing: <VerifyPill status={status} /></span>
          {listing ? <span>Seller's pre-check: <CheckPill check={listing} /></span> : <span>No seller pre-check</span>}
        </span>
      </div>

      <div className="hub-grid">
        <div className="stack" style={{ gap: 8 }}>
          <b>1. Photos</b>
          <PhotoPicker photos={photos} onChange={setPhotos} disabled={busy} />
          <div className="row">
            <button className="btn btn-sm" onClick={run} disabled={!photos.length || busy}>{busy ? "Checking photos…" : hub ? "Check again" : "Run photo check"}</button>
            {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}</span>}
          </div>
          {hub && <CheckReport check={hub} />}
          {counted !== null && (
            <div className={counted >= item.size ? "subtle" : "banner"}>
              Bottles counted in the photos: <b>{counted}</b> of {item.size} listed{counted < item.size ? ". Photograph the whole lot, or count them by hand." : "."}
            </div>
          )}
        </div>

        {cfg.scale && (
          <div className="stack" style={{ gap: 8 }}>
            <b>2. Scale</b>
            <div className="form-grid">
              <label className="field">Weight now (g)<input inputMode="decimal" value={gross} onChange={(e) => setGross(decimal(e.target.value))} /></label>
              <label className="field">Same bottle empty (g)<input inputMode="decimal" value={empty} onChange={(e) => setEmpty(decimal(e.target.value))} /></label>
            </div>
            <span className="subtle">
              Weigh an empty reference bottle of the same {item.size} ml model (cap on, as weighed now); we don't have empty weights on file yet. {cfg.scale.densityNote}.
            </span>
            {scale ? (
              <div>
                About <b className="tabular">{Math.round(scale.ml)} ml</b> left = <b className="tabular">{Math.round(scale.fill * 100)}%</b> of {item.size} ml
                {overFull && <div className="subtle" style={{ color: "var(--warn)" }}>That's more than a full {item.size} ml bottle: check the empty weight and the listed size.</div>}
              </div>
            ) : Number(gross) > 0 && Number(empty) > 0 ? null : (
              <span className="subtle">Enter both weights to measure the {words.condition}.</span>
            )}
          </div>
        )}
      </div>

      <div className={`hub-verdict ${rec.cls}`}>
        <div><b>{rec.label}</b> <span className="subtle">(from the evidence above; your call)</span></div>
        <ul>{assessment.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <div className="row">
          <button className="btn btn-primary" onClick={() => onDecide(true)}>Pass</button>
          <button className="btn btn-danger" onClick={() => onDecide(false)}>Fail</button>
        </div>
      </div>
    </div>
  );
}
