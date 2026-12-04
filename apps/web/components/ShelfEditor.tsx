"use client";

import type { Availability, OwnedItem, PhotoCheck, ResolvedItem, Valuation } from "@qzips/core";
import { Fragment, useMemo, useState } from "react";
import { amountText, itemSubtitle, plugin, ui, words } from "@/lib/category";
import { entries } from "@/lib/engine";
import { useStore, type BottleInput } from "@/lib/store";
import { runPhotoCheck, useListingChecks, type Photo, type PhotoCheckError } from "@/lib/vision";
import { CheckPill, CheckReport, PhotoPicker } from "./PhotoCheck";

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

/** The viewer's bottles, editable: rating, status, size / quantity, fill / condition, price; add and remove. */
export function ShelfEditor({ items, vals }: { items: ResolvedItem[]; vals: Valuation[] }) {
  const { updateBottle, removeBottle } = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const { checks, save } = useListingChecks();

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
            {items.map((r, i) =>
              editing === r.item.id ? (
                <EditRow key={r.item.id} r={r} onDone={() => setEditing(null)} />
              ) : (
                <Fragment key={r.item.id}>
                <tr>
                  <td>
                    <b>{r.entry.name}</b><div className="subtle">{r.entry.brand} · {itemSubtitle(r.entry.meta)}</div>
                    {checks[r.item.id] && (
                      <button className="link-btn" onClick={() => setChecking(checking === r.item.id ? null : r.item.id)} aria-label={`Photo check for ${r.entry.name}`}>
                        <CheckPill check={checks[r.item.id]!} />
                      </button>
                    )}
                  </td>
                  <td className="tabular">{amountText(r.item)}</td>
                  <td><Stars value={r.item.rating} label={`Your rating for ${r.entry.name}`} onChange={(rating) => updateBottle(r.item.id, { rating })} /></td>
                  <td className="tabular">${Math.round(vals[i]!.estimate)} <span className="subtle">(${Math.round(vals[i]!.low)}–${Math.round(vals[i]!.high)}, {vals[i]!.basis === "comps" ? `${vals[i]!.compCount} comps` : "retail-based"})</span></td>
                  <td className="tabular">{vals[i]!.ownerPrice ? <>${vals[i]!.ownerPrice!.value} <span className="subtle">{vals[i]!.ownerPrice!.position === "within" ? "in range" : vals[i]!.ownerPrice!.position}</span></> : <span className="subtle">—</span>}</td>
                  <td>
                    <select
                      className="input"
                      aria-label={`Trade status for ${r.entry.name}`}
                      value={r.item.availability}
                      onChange={(e) => updateBottle(r.item.id, { availability: e.target.value as Availability })}
                    >
                      {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn btn-sm" onClick={() => setEditing(r.item.id)}>Edit</button>{" "}
                    <button className="btn btn-sm" onClick={() => setChecking(checking === r.item.id ? null : r.item.id)} aria-expanded={checking === r.item.id}>
                      📷 {checks[r.item.id] ? "Recheck" : "Photo check"}
                    </button>{" "}
                    <button
                      className="btn btn-sm btn-danger"
                      aria-label={`Remove ${r.entry.name}`}
                      onClick={() => {
                        if (window.confirm(`Remove ${r.entry.name} from your ${words.shelf}?`)) removeBottle(r.item.id);
                      }}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
                {checking === r.item.id && (
                  <tr className="check-row">
                    <td colSpan={7}>
                      <ListingCheck r={r} existing={checks[r.item.id]} onDone={(c) => save(r.item.id, c)} onClose={() => setChecking(null)} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ),
            )}
          </tbody>
        </table>
      </div>
      <AddBottle onChecked={save} />
    </section>
  );
}

/** Seller's photo pre-check on a bottle already listed. */
function ListingCheck({ r, existing, onDone, onClose }: { r: ResolvedItem; existing?: PhotoCheck; onDone: (c: PhotoCheck) => void; onClose: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await runPhotoCheck({ mode: "inspect", stage: "listing", catalogId: r.entry.id, declared: { size: r.item.size, fill: r.item.fill }, photos }));
      setPhotos([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const low = existing?.fillEstimate !== undefined && existing.fillEstimate < r.item.fill - 0.1;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="subtle">
        Photo pre-check for <b style={{ color: "var(--ink)" }}>{r.entry.name}</b> (listed as {amountText(r.item)}). It catches problems before the hub does, so a trade doesn't fall through at inspection.
      </div>
      {existing && <CheckReport check={existing} />}
      {low && <div className="banner">The photos suggest less than you listed. Consider editing the {words.condition} so the hub inspection passes.</div>}
      <PhotoPicker photos={photos} onChange={setPhotos} disabled={busy} />
      <div className="row">
        <button className="btn btn-primary btn-sm" onClick={run} disabled={!photos.length || busy}>{busy ? "Checking photos…" : existing ? "Check again" : "Check photos"}</button>
        <button className="btn btn-sm" onClick={onClose} disabled={busy}>Close</button>
        {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}</span>}
      </div>
    </div>
  );
}

function EditRow({ r, onDone }: { r: ResolvedItem; onDone: () => void }) {
  const { updateBottle } = useStore();
  const [size, setSize] = useState(String(r.item.size));
  const [fill, setFill] = useState(String(Math.round(r.item.fill * 100)));
  const [price, setPrice] = useState(r.item.ownerPrice == null ? "" : String(r.item.ownerPrice));
  const err = validate(size, fill, price);
  const save = () => {
    if (err) return;
    updateBottle(r.item.id, { size: Number(size), fill: Number(fill) / 100, ownerPrice: price === "" ? undefined : Number(price) });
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
          $<input className="input input-sm" inputMode="decimal" value={price} placeholder="none" onChange={(e) => setPrice(e.target.value)} aria-label="Your price" />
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
  const s = Number(size), f = Number(fill), p = Number(price);
  const sizeName = amount.sizeLabel.replace(/ \(.*\)$/, "");
  const fillName = amount.fillLabel.replace(/ \(.*\)$/, "");
  if (!size || !Number.isFinite(s) || s <= 0 || s > amount.sizeMax || (amount.sizeDefault === 1 && !Number.isInteger(s)))
    return `${sizeName} must be 1–${amount.sizeMax}`;
  if (fill === "" || !Number.isFinite(f) || f < 0 || f > 100) return `${fillName} must be 0–100%`;
  if (price !== "" && (!Number.isFinite(p) || p < 0)) return "Price must be a number";
  return null;
}

type AddStep = "closed" | "photos" | "identify" | "amount" | "details";

/**
 * Add a bottle. Scan it (photos -> "is this your bottle?" -> "is this how much
 * is left?" -> details) or pick it from the catalog by hand. The scan's photo
 * check is kept as the bottle's listing pre-check.
 */
function AddBottle({ onChecked }: { onChecked: (itemId: string, c: PhotoCheck) => void }) {
  const { addBottle, storage } = useStore();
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

  const reset = () => {
    setStep("closed");
    setPhotos([]);
    setCheck(null);
    setPicking(false);
    setAdjusting(false);
    setPrice("");
    setError(null);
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
      setError(err.notConfigured ? `${err.message}. Add it by hand instead.` : err.message);
    } finally {
      setScanning(false);
    }
  };

  const submit = async () => {
    if (invalid) return;
    setBusy(true);
    setError(null);
    const input: BottleInput = {
      catalogId,
      size: Number(size),
      fill: Number(fill) / 100,
      availability,
      rating,
      ownerPrice: price === "" ? undefined : Number(price),
    };
    try {
      const item = await addBottle(input);
      if (check) onChecked(item.id, { ...check, catalogId });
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
        <button className="btn btn-primary" onClick={() => setStep("photos")}>📷 Scan a {plugin.viz.itemNoun}</button>
        <button className="btn" onClick={() => { setCheck(null); setPicking(true); setAdjusting(true); setSize(String(amount.sizeDefault)); setFill("100"); setStep("details"); }}>+ Add by hand</button>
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
            <button className="btn btn-primary" onClick={scan} disabled={!photos.length || scanning}>{scanning ? "Checking photos…" : "Check photos"}</button>
            <button className="btn" onClick={reset} disabled={scanning}>Cancel</button>
            {scanning && <span className="subtle">This can take up to a minute.</span>}
          </div>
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
                </label>
                <label className="field">{amount.sizeLabel}<input inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} /></label>
                <label className="field">{amount.fillLabel}<input inputMode="numeric" value={fill} onChange={(e) => setFill(e.target.value)} /></label>
              </>
            )}
            <label className="field">Your price ($, optional)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            <label className="field">
              Trade status
              <select value={availability} onChange={(e) => setAvailability(e.target.value as Availability)}>
                {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <div className="field">Your rating<Stars value={rating} label="Your rating" onChange={setRating} /></div>
          </div>
          {check && <CheckReport check={check} showFill={false} />}
          <div className="row">
            <button className="btn btn-primary" onClick={submit} disabled={!!invalid || busy || storage === "loading"}>{busy ? "Saving…" : `Add to ${words.shelf}`}</button>
            <button className="btn" onClick={reset}>Cancel</button>
          </div>
        </div>
      )}
      {(error || (step === "details" && invalid)) && <p className="subtle" style={{ color: "var(--bad)" }}>{error ?? invalid}</p>}
    </div>
  );
}
