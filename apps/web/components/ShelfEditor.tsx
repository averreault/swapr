"use client";

import { ConfirmButton } from "./ConfirmButton";
import type { Availability, CatalogEntry, OwnedItem, PhotoCheck, ResolvedItem, Valuation } from "@qzips/core";
import { Fragment, useMemo, useState } from "react";
import { amountText, itemSubtitle, plugin, ui, words } from "@/lib/category";
import { DB_SCHEMA } from "@/lib/db-schema";
import { entries } from "@/lib/engine";
import { useStore, type BottleInput } from "@/lib/store";
import { bottleStatus, useReviews, verifyItem, type BottleStatus } from "@/lib/reviews";
import { runPhotoCheck, shrinkForReview, useListingChecks, type Photo, type PhotoCheckError } from "@/lib/vision";
import { CheckReport, PhotoPicker } from "./PhotoCheck";
import { ItemRequestForm, MyItemRequests } from "./ItemRequest";
import { VerdictBox, VerifyPill } from "./Verification";

const STATUS: { value: Availability; label: string }[] = [
  { value: "want-to-trade", label: "Want to trade" },
  { value: "open-to-trade", label: "Open to trade" },
  { value: "keep", label: "Not available" },
];

type Rating = NonNullable<OwnedItem["rating"]>;

function Stars({ value, onChange, label }: { value: number | undefined; onChange: (r: Rating) => void; label: string }) {
  return (
    <span className="stars" role="radiogroup" aria-label={label}>
      {([1, 2, 3, 4, 5] as const).map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          aria-label={`${r} of 5`}
          className={`star ${value !== undefined && r <= value ? "on" : ""}`}
          onClick={() => onChange(r)}
        >
          ★
        </button>
      ))}
    </span>
  );
}

const { amount } = ui;
/** Highest asking price a seller can set. */
const PRICE_MAX = DB_SCHEMA[ui.id].priceMax;
const PRICE_MAX_TEXT = `$${PRICE_MAX.toLocaleString("en-US")}`;

/** Send a listing the scan couldn't verify (or couldn't scan) to our team. */
async function sendToTeam(
  submit: ReturnType<typeof useReviews>["submit"],
  a: { item: OwnedItem; entry: CatalogEntry; check: PhotoCheck | null; photos: Photo[]; reasons: string[]; note: string },
) {
  const photos = await Promise.all(a.photos.map(shrinkForReview));
  return submit({
    itemId: a.item.id,
    ownerId: a.item.ownerId,
    listing: { catalogId: a.item.catalogId, size: a.item.size, fill: a.item.fill },
    reasons: a.reasons,
    check: a.check ?? undefined,
    photos,
    sellerNote: a.note.trim() || undefined,
  });
}

function TeamNote({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <label className="field">
      Note for our team (optional)
      <textarea className="input" rows={2} value={value} disabled={disabled} placeholder="e.g. the batch code is on the box, not the bottle" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** The viewer's bottles, editable: rating, status, size / quantity, fill / condition, price; add and remove. */
export function ShelfEditor({ items, vals }: { items: ResolvedItem[]; vals: Valuation[] }) {
  const { updateBottle, removeBottle, tradeOf, setNotice, viewerId } = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const tell = (err: string | null) => err && setNotice(err);
  const [checking, setChecking] = useState<string | null>(null);
  const { checks, save } = useListingChecks();
  const { reviews } = useReviews();

  return (
    <section className="card">
      <div className="card-title">
        <h3>Your {plugin.viz.itemNounPlural}</h3>
        <span className="subtle">Rate each one 1–5: ratings shape your recommendations</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="data">
          <thead>
            <tr><th>{plugin.viz.itemNoun}</th><th>{amount.fillLabel.replace(/ \(%\)$/, "")}</th><th>Your rating</th><th>Estimated value</th><th>Your price</th><th>Trade status</th><th /></tr>
          </thead>
          <tbody>
            {items.map((r, i) => {
              const status = bottleStatus(r.item, checks[r.item.id], reviews);
              // Only bottles that still need it can be verified: not verified ones, or ones the team turned down.
              const canVerify = status.kind === "unverified" || status.kind === "rejected";
              return editing === r.item.id ? (
                <EditRow key={r.item.id} r={r} onDone={() => setEditing(null)} />
              ) : (
                <Fragment key={r.item.id}>
                <tr>
                  <td>
                    <b>{r.entry.name}</b><div className="subtle">{r.entry.brand} · {itemSubtitle(r.entry.meta)}</div>
                    {canVerify ? (
                      <button className="link-btn" onClick={() => setChecking(checking === r.item.id ? null : r.item.id)} aria-label={`Verify ${r.entry.name}`}>
                        <VerifyPill status={status} />
                      </button>
                    ) : (
                      <div><VerifyPill status={status} /></div>
                    )}
                  </td>
                  <td className="tabular">{amountText(r.item)}</td>
                  <td><Stars value={r.item.rating} label={`Your rating for ${r.entry.name}`} onChange={(rating) => tell(updateBottle(r.item.id, { rating }))} /></td>
                  <td className="tabular">${Math.round(vals[i]!.estimate)} <span className="subtle">(${Math.round(vals[i]!.low)}–${Math.round(vals[i]!.high)}, {vals[i]!.basis === "comps" ? `${vals[i]!.compCount} comps` : "retail-based"})</span></td>
                  <td className="tabular">{vals[i]!.ownerPrice ? <>${vals[i]!.ownerPrice!.value} <span className="subtle">{vals[i]!.ownerPrice!.position === "within" ? "in range" : vals[i]!.ownerPrice!.position}</span></> : <span className="subtle">—</span>}</td>
                  <td>
                    <select
                      className="input"
                      aria-label={`Trade status for ${r.entry.name}`}
                      value={r.item.availability}
                      onChange={(e) => tell(updateBottle(r.item.id, { availability: e.target.value as Availability }))}
                    >
                      {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {tradeOf(r.item.id) ? (
                      <span className="subtle" title="Its details are locked while it's in a trade">🔒 In a trade </span>
                    ) : (
                      <><button className="btn btn-sm" onClick={() => setEditing(r.item.id)}>Edit</button>{" "}</>
                    )}
                    {canVerify && (
                      <><button className="btn btn-sm" onClick={() => setChecking(checking === r.item.id ? null : r.item.id)} aria-expanded={checking === r.item.id}>
                        📷 Verify
                      </button>{" "}</>
                    )}
                    <ConfirmButton
                      className="btn btn-sm btn-danger"
                      ariaLabel={`Remove ${r.entry.name}`}
                      label="✕"
                      question={`Remove ${r.entry.name}?`}
                      confirmLabel="Remove"
                      onConfirm={() => tell(removeBottle(r.item.id))}
                    />
                  </td>
                </tr>
                {checking === r.item.id && canVerify && (
                  <tr className="check-row">
                    <td colSpan={7}>
                      <ListingCheck r={r} existing={checks[r.item.id]} status={status} onDone={(c) => save(r.item.id, c)} onClose={() => setChecking(null)} />
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* A new viewer starts a fresh scan (the bottle is added to whoever is viewing). */}
      <AddBottle key={viewerId} onChecked={save} />
      <MyItemRequests />
    </section>
  );
}

/**
 * Verify a bottle already listed: scan it, and if the scan can't verify it
 * (or isn't available), send the photos to our team.
 */
function ListingCheck({ r, existing, status, onDone, onClose }: { r: ResolvedItem; existing?: PhotoCheck; status: BottleStatus; onDone: (c: PhotoCheck) => Promise<void>; onClose: () => void }) {
  const { submit } = useReviews();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanFailed, setScanFailed] = useState(false);
  /** The check run on the photos in hand (so they're the ones sent to the team). */
  const [fresh, setFresh] = useState<PhotoCheck | null>(null);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const noun = plugin.viz.itemNoun;

  const run = async () => {
    setBusy(true);
    setError(null);
    setScanFailed(false);
    setSent(null);
    try {
      let c: PhotoCheck;
      try {
        c = await runPhotoCheck({ mode: "inspect", stage: "listing", catalogId: r.entry.id, declared: { size: r.item.size, fill: r.item.fill }, photos });
      } catch (e) {
        setError((e as Error).message);
        setScanFailed(true);
        return;
      }
      setFresh(c);
      await onDone(c);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verification = fresh ? verifyItem({ catalogId: r.item.catalogId, size: r.item.size, fill: r.item.fill }, fresh) : status.verification;
  const rejected = status.kind === "rejected";
  // One open review at a time; after a rejection, new photos always go to a person.
  const canSend = photos.length > 0 && status.kind !== "in-review" && (scanFailed || (!!fresh && (verification?.verdict === "needs-review" || rejected)));
  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const reasons = [
        ...(rejected ? ["New photos after our team couldn't verify it"] : []),
        ...(fresh && verification ? verification.reasons : ["The photo scan wasn't available"]),
      ];
      const { notified } = await sendToTeam(submit, { item: r.item, entry: r.entry, check: fresh, photos, reasons, note });
      setSent(notified ? "Sent. Our team has been notified and will check the photos by hand." : "Sent. Our team will check the photos by hand.");
      setPhotos([]);
      setFresh(null);
      setScanFailed(false);
      setNote("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const shown = fresh ?? existing;
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString() : "");
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="subtle">
        Verify <b style={{ color: "var(--ink)" }}>{r.entry.name}</b> (listed as {amountText(r.item)}). Scan it and we check it's the right {noun} with the amount listed; if the scan can't tell, our team checks your photos by hand. Verified {plugin.viz.itemNounPlural} are less likely to fall through at the hub.
      </div>
      <div className="row" style={{ gap: 8 }}>
        <VerifyPill status={status} />
        {status.kind === "in-review" && <span className="subtle">Our team is checking the photos you sent on {when(status.review?.createdAt)}.</span>}
        {status.kind === "team-verified" && <span className="subtle">Checked by hand on {when(status.review?.decidedAt)}.</span>}
        {status.kind === "rejected" && (
          <span className="subtle">Our team couldn't verify it{status.review?.teamNote ? `: “${status.review.teamNote}”` : ""}. Fix the listing or send new photos.</span>
        )}
      </div>
      {shown && <CheckReport check={shown} />}
      {rejected && fresh && verification?.verdict === "verified" && (
        <div className="banner">The scan looks fine, but our team's decision stands until they see these photos. Send them to our team.</div>
      )}
      {verification && shown && status.kind !== "team-verified" && status.kind !== "in-review" && !(rejected && verification.verdict === "verified") && (
        <VerdictBox v={verification} noun={noun} pending={fresh ? "Edit the listing if it's wrong, or send these photos to our team to check by hand." : "Edit the listing if it's wrong, or scan it again: if the scan still can't verify it, you can send the photos to our team."} />
      )}
      {sent && <div className="banner">{sent}</div>}
      <PhotoPicker photos={photos} onChange={(p) => { setPhotos(p); setFresh(null); setScanFailed(false); }} disabled={busy || sending} />
      {canSend && <TeamNote value={note} onChange={setNote} disabled={sending} />}
      <div className="row">
        <button className="btn btn-primary btn-sm" onClick={run} disabled={!photos.length || busy || sending}>{busy ? "Checking photos…" : shown ? "Scan again" : "Scan to verify"}</button>
        {canSend && <button className="btn btn-primary btn-sm" onClick={send} disabled={sending}>{sending ? "Sending…" : "Send to our team"}</button>}
        <button className="btn btn-sm" onClick={onClose} disabled={busy || sending}>Close</button>
        {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}{scanFailed && photos.length ? ". You can send the photos to our team instead." : ""}</span>}
      </div>
    </div>
  );
}

function EditRow({ r, onDone }: { r: ResolvedItem; onDone: () => void }) {
  const { updateBottle } = useStore();
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [size, setSize] = useState(String(r.item.size));
  const [fill, setFill] = useState(String(Math.round(r.item.fill * 100)));
  const [price, setPrice] = useState(r.item.ownerPrice == null ? "" : String(r.item.ownerPrice));
  const err = validate(size, fill, price) ?? saveErr;
  const origFill = String(Math.round(r.item.fill * 100));
  const save = () => {
    if (validate(size, fill, price)) return;
    // An untouched fill keeps its exact value (re-rounding it would clear a verification).
    const e = updateBottle(r.item.id, {
      size: Number(size),
      fill: fill.trim() === origFill ? r.item.fill : Number(fill) / 100,
      ownerPrice: price.trim() === "" ? undefined : Number(price),
    });
    if (e) return setSaveErr(e);
    onDone();
  };
  return (
    <tr>
      <td><b>{r.entry.name}</b><div className="subtle">{r.entry.brand}</div></td>
      <td>
        <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
          <label className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
            <input className="input input-sm" inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} aria-label={amount.sizeLabel} />
            <span className="subtle">{amount.sizeLabel}</span>
          </label>
          <label className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
            <input className="input input-sm" inputMode="numeric" value={fill} onChange={(e) => setFill(e.target.value)} aria-label={amount.fillLabel} />
            <span className="subtle">{amount.fillLabel}</span>
          </label>
        </div>
      </td>
      <td />
      <td className="subtle">{err ?? "Value updates when you save"}</td>
      <td>
        <label className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
          $<input className="input input-sm" inputMode="decimal" value={price} placeholder="none" onChange={(e) => setPrice(e.target.value)} aria-label={`Your price, up to ${PRICE_MAX_TEXT}`} title={`Up to ${PRICE_MAX_TEXT}`} />
        </label>
      </td>
      <td />
      <td style={{ whiteSpace: "nowrap" }}>
        <button className="btn btn-sm btn-primary" onClick={save} disabled={!!err}>Save</button>{" "}
        <button className="btn btn-sm" onClick={onDone}>Cancel</button>
      </td>
    </tr>
  );
}

function validate(size: string, fill: string, price: string): string | null {
  const s = Number(size.trim()), f = Number(fill.trim()), p = Number(price.trim());
  const sizeName = amount.sizeLabel.replace(/ \(.*\)$/, "");
  const fillName = amount.fillLabel.replace(/ \(.*\)$/, "");
  // Whole numbers only: ml and bottles are saved as integers.
  if (!/^\d+$/.test(size.trim()) || !Number.isInteger(s) || s < 1 || s > amount.sizeMax) return `${sizeName} must be a whole number, 1–${amount.sizeMax}`;
  if (!/^\d+$/.test(fill.trim()) || f < 0 || f > 100) return `${fillName} must be a whole number, 0–100`;
  if (price.trim() !== "" && (!/^\d+(\.\d{1,2})?$/.test(price.trim()) || !Number.isFinite(p) || p < 0)) return "Price must be an amount like 120 or 120.50";
  if (price.trim() !== "" && p > PRICE_MAX) return `Your price can be at most ${PRICE_MAX_TEXT} per ${ui.id === "wine" ? "lot" : plugin.viz.itemNoun}`;
  return null;
}

type AddStep = "closed" | "photos" | "identify" | "amount" | "details" | "request";

/**
 * Add a bottle. Always from a scan (photos -> "is this your bottle?" -> "is
 * this how much is left?" -> details), so it can be verified. Only when the
 * scan can't run does the seller enter it themselves, and then the photos go
 * to our team. The scan's photo check is kept as the bottle's listing pre-check.
 */
function AddBottle({ onChecked }: { onChecked: (itemId: string, c: PhotoCheck) => Promise<void> }) {
  const { addBottle, storage, setNotice } = useStore();
  const { submit: submitReview } = useReviews();
  const [scanFailed, setScanFailed] = useState(false);
  const [note, setNote] = useState("");
  /** Where "Not in our catalog?" was opened from, to go back to on Cancel. */
  const [requestFrom, setRequestFrom] = useState<AddStep>("closed");
  const openRequest = () => {
    setRequestFrom(step);
    setError(null);
    setStep("request");
  };
  const notListed = (
    <button className="link-btn" onClick={openRequest}>Not in our catalog? Request it</button>
  );
  const sorted = useMemo(() => [...entries].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name)), []);
  const [step, setStep] = useState<AddStep>("closed");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [check, setCheck] = useState<PhotoCheck | null>(null);
  const [scanning, setScanning] = useState(false);
  const [picking, setPicking] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [catalogId, setCatalogId] = useState(sorted[0]?.id ?? "");
  const [size, setSize] = useState(String(amount.sizeDefault));
  const [fill, setFill] = useState("100");
  const [price, setPrice] = useState("");
  const [rating, setRating] = useState<Rating>(3);
  const [availability, setAvailability] = useState<Availability>("open-to-trade");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = validate(size, fill, price);
  const entry = entries.find((e) => e.id === catalogId);
  /** What the scan says about the listing as it stands (changing the bottle or amount can undo it). */
  const verdict = check && !invalid ? verifyItem({ catalogId, size: Number(size), fill: Number(fill) / 100 }, check) : null;
  /** Photos the scan couldn't verify (or couldn't scan) go to our team when the bottle is added. */
  const toTeam = photos.length > 0 && (!check || verdict?.verdict === "needs-review");

  const reset = () => {
    setStep("closed");
    setPhotos([]);
    setCheck(null);
    setPicking(false);
    setAdjusting(false);
    setPrice("");
    setError(null);
    setScanFailed(false);
    setNote("");
  };

  /** Size the scan suggests for an entry: the label's size, else the usual size. */
  const sizeFor = (id: string, c: PhotoCheck | null) => {
    if (c?.sizeEstimate) return String(Math.round(c.sizeEstimate));
    const e = entries.find((x) => x.id === id);
    return String(amount.sizeDefault === 1 ? 1 : (e?.retailSize ?? amount.sizeDefault));
  };

  const scan = async () => {
    setScanning(true);
    setError(null);
    try {
      const c = await runPhotoCheck({ mode: "identify", photos });
      setCheck(c);
      const id = c.catalogId ?? "";
      setCatalogId(id || (sorted[0]?.id ?? ""));
      setPicking(!c.catalogId);
      setSize(sizeFor(id, c));
      setFill(String(Math.round((c.fillEstimate ?? 1) * 100)));
      setStep("identify");
    } catch (e) {
      const err = e as PhotoCheckError;
      setError(err.notConfigured ? "The photo scan isn't set up on this server" : err.message);
      setScanFailed(true);
    } finally {
      setScanning(false);
    }
  };

  const submit = async () => {
    // Every bottle comes from a scan: its check, or (scan failed) photos for our team.
    if (invalid || (!check && !photos.length)) return;
    setBusy(true);
    setError(null);
    const input: BottleInput = {
      catalogId,
      size: Number(size),
      fill: Number(fill) / 100,
      availability,
      rating,
      ownerPrice: price.trim() === "" ? undefined : Number(price),
    };
    try {
      const item = await addBottle(input);
      let attachErr: string | null = null;
      if (check) await onChecked(item.id, check).catch((e: Error) => { attachErr = e.message; });
      if (attachErr) {
        setNotice(`Added, but its photo check couldn't be saved (${attachErr}). Use Verify on the ${plugin.viz.itemNoun} to scan it again.`);
      } else if (toTeam && entry) {
        try {
          const reasons = verdict ? verdict.reasons : ["The photo scan wasn't available"];
          const { notified } = await sendToTeam(submitReview, { item, entry, check, photos, reasons, note });
          setNotice(`Added. We couldn't verify it from the photos, so our team ${notified ? "has been notified and " : ""}will check them by hand.`);
        } catch (e) {
          setNotice(`Added, but sending the photos to our team failed: ${(e as Error).message}. Use Verify on the ${plugin.viz.itemNoun} to try again.`);
        }
      } else if (verdict?.verdict === "verified") {
        setNotice(`Added and verified: the right ${plugin.viz.itemNoun}, with the amount you listed.`);
      }
      reset();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (step === "closed")
    return (
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={() => setStep("photos")}>📷 Scan a {plugin.viz.itemNoun} to add it</button>
        <span className="subtle">Every {plugin.viz.itemNoun} is added from a scan, so we can verify it.</span>
        {notListed}
      </div>
    );

  if (step === "request")
    return (
      <div className="scan-add">
        <ItemRequestForm
          photos={photos}
          labelText={check?.labelText || undefined}
          onDone={reset}
          onCancel={() => (requestFrom === "closed" ? reset() : setStep(requestFrom))}
        />
      </div>
    );

  const Art = ui.Art;
  const amountNow = amountText({ size: Number(size) || 0, fill: (Number(fill) || 0) / 100 });
  const STEPS: [AddStep, string][] = [["photos", "Photos"], ["identify", "Which one"], ["amount", "How much"], ["details", "Details"]];

  return (
    <div className="scan-add">
      <div className="card-title" style={{ marginBottom: 8 }}>
        <h3>Add a {plugin.viz.itemNoun}</h3>
        {check || step === "photos" ? (
          <ol className="scan-steps" aria-label="Steps">
            {STEPS.map(([s, label]) => <li key={s} className={s === step ? "current" : ""}>{label}</li>)}
          </ol>
        ) : null}
      </div>

      {step === "photos" && (
        <div className="stack" style={{ gap: 10 }}>
          <p className="muted" style={{ margin: 0 }}>Take a few photos and we'll work out which {plugin.viz.itemNoun} it is and how much is left. You confirm each step.</p>
          <PhotoPicker photos={photos} onChange={setPhotos} disabled={scanning} />
          <div className="row">
            <button className="btn btn-primary" onClick={scan} disabled={!photos.length || scanning}>{scanning ? "Checking photos…" : scanFailed ? "Try the scan again" : "Check photos"}</button>
            <button className="btn" onClick={reset} disabled={scanning}>Cancel</button>
            {scanning && <span className="subtle">This can take up to a minute.</span>}
          </div>
          {scanFailed && photos.length > 0 && !scanning && (
            <div className="banner">
              The scan couldn't check these photos. You can fill in the details yourself and we'll send the photos to our team to verify by hand.{" "}
              <button className="btn btn-sm" onClick={() => { setError(null); setCheck(null); setPicking(true); setAdjusting(true); setSize(sizeFor(catalogId, null)); setFill("100"); setStep("details"); }}>Enter it myself, send to our team</button>{" "}
              {notListed}
            </div>
          )}
        </div>
      )}

      {step === "identify" && check && (
        <div className="stack" style={{ gap: 10 }}>
          {!picking && entry ? (
            <div className="scan-confirm">
              <div className="scan-art"><Art entry={entry} fill={Number(fill) / 100} size={90} count={amount.sizeDefault === 1 ? Number(size) : undefined} /></div>
              <div>
                <div className="eyebrow">Is this your {plugin.viz.itemNoun}?</div>
                <h3 style={{ margin: "2px 0" }}>{entry.name}</h3>
                <div className="subtle">{entry.brand} · {itemSubtitle(entry.meta)}</div>
                {check.matchConfidence !== undefined && <div className="subtle">Match confidence {Math.round(check.matchConfidence * 100)}%</div>}
                {check.labelText && <div className="subtle">Label reads “{check.labelText}”</div>}
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn btn-primary" onClick={() => setStep("amount")}>Yes, that's it</button>
                  <button className="btn" onClick={() => setPicking(true)}>No, choose another</button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <p className="muted" style={{ margin: 0 }}>
                {check.catalogId ? `Which ${plugin.viz.itemNoun} is it?` : `We couldn't tell which ${plugin.viz.itemNoun} this is${check.labelText ? ` (label reads “${check.labelText}”)` : ""}. Choose it:`}
              </p>
              <label className="field wide">
                {words.product}
                <select value={catalogId} onChange={(e) => { setCatalogId(e.target.value); setSize(sizeFor(e.target.value, check)); }}>
                  {sorted.map((e) => <option key={e.id} value={e.id}>{e.brand} — {e.name}</option>)}
                </select>
              </label>
              <div className="row">
                <button className="btn btn-primary" onClick={() => { setPicking(false); setStep("amount"); }}>Use this one</button>
                <button className="btn" onClick={() => setStep("photos")}>Retake photos</button>
                {notListed}
              </div>
            </>
          )}
        </div>
      )}

      {step === "amount" && entry && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="scan-confirm">
            <div className="scan-art"><Art entry={entry} fill={Number(fill) / 100} size={90} count={amount.sizeDefault === 1 ? Number(size) : undefined} /></div>
            <div>
              <div className="eyebrow">{ui.id === "wine" ? "Is this right?" : "Is this how much is left?"}</div>
              <h3 style={{ margin: "2px 0" }}>{check?.fillEstimate === undefined ? amountNow : `About ${amountNow}`}</h3>
              {check?.fillEstimate !== undefined ? <div className="subtle">{check.fillReasoning}</div> : <div className="subtle">The photos didn't show this clearly. Please check it.</div>}
              {!adjusting && (
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn btn-primary" onClick={() => setStep("details")} disabled={!!invalid}>Yes, that's right</button>
                  <button className="btn" onClick={() => setAdjusting(true)}>No, adjust</button>
                </div>
              )}
            </div>
          </div>
          {adjusting && (
            <>
              <div className="form-grid">
                <label className="field">{amount.sizeLabel}<input inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} /></label>
                <label className="field">{amount.fillLabel}<input inputMode="numeric" value={fill} onChange={(e) => setFill(e.target.value)} /></label>
              </div>
              <div className="row">
                <button className="btn btn-primary" onClick={() => setStep("details")} disabled={!!invalid}>Continue</button>
                {invalid && <span className="subtle" style={{ color: "var(--bad)" }}>{invalid}</span>}
              </div>
            </>
          )}
        </div>
      )}

      {step === "details" && (
        <div className="stack" style={{ gap: 10 }}>
          {check && entry ? (
            <div className="subtle"><b style={{ color: "var(--ink)" }}>{entry.brand} — {entry.name}</b> · {amountNow} <button className="link-btn" onClick={() => setStep("amount")}>change</button></div>
          ) : null}
          <div className="form-grid">
            {!check && (
              <>
                <label className="field wide">
                  {words.product}
                  <select value={catalogId} onChange={(e) => setCatalogId(e.target.value)}>
                    {sorted.map((e) => <option key={e.id} value={e.id}>{e.brand} — {e.name}</option>)}
                  </select>
                  {notListed}
                </label>
                <label className="field">{amount.sizeLabel}<input inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} /></label>
                <label className="field">{amount.fillLabel}<input inputMode="numeric" value={fill} onChange={(e) => setFill(e.target.value)} /></label>
              </>
            )}
            <label className="field">
              Your price ($, optional, up to {PRICE_MAX_TEXT})
              <input inputMode="decimal" value={price} placeholder={`max ${PRICE_MAX_TEXT}`} onChange={(e) => setPrice(e.target.value)} />
            </label>
            <label className="field">
              Trade status
              <select value={availability} onChange={(e) => setAvailability(e.target.value as Availability)}>
                {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <div className="field">Your rating<Stars value={rating} label="Your rating" onChange={setRating} /></div>
          </div>
          {check && <CheckReport check={check} showFill={false} />}
          {verdict && <VerdictBox v={verdict} noun={plugin.viz.itemNoun} pending="When you add it, we'll send your photos to our team to check by hand. You can still trade it meanwhile." />}
          {!check && photos.length > 0 && (
            <div className="hub-verdict warn">
              <b>Our team will verify this one</b>
              <div className="subtle">The photo scan wasn't available, so when you add it we'll send your {photos.length} photo{photos.length > 1 ? "s" : ""} to our team to check it's the right {plugin.viz.itemNoun} with the amount you listed.</div>
            </div>
          )}
          {toTeam && <TeamNote value={note} onChange={setNote} disabled={busy} />}
          <div className="row">
            <button className="btn btn-primary" onClick={submit} disabled={!!invalid || busy || storage === "loading" || (!check && !photos.length)}>{busy ? (toTeam ? "Saving and sending…" : "Saving…") : toTeam ? `Add and send to our team` : `Add to ${words.shelf}`}</button>
            <button className="btn" onClick={reset}>Cancel</button>
          </div>
        </div>
      )}
      {(error || (step === "details" && invalid)) && <p className="subtle" style={{ color: "var(--bad)" }}>{error ?? invalid}</p>}
    </div>
  );
}
