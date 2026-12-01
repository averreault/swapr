"use client";

import type { Availability, OwnedItem, ResolvedItem, Valuation } from "@qzips/core";
import { useMemo, useState } from "react";
import { amountText, itemSubtitle, plugin, ui, words } from "@/lib/category";
import { entries } from "@/lib/engine";
import { useStore, type BottleInput } from "@/lib/store";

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
                <tr key={r.item.id}>
                  <td><b>{r.entry.name}</b><div className="subtle">{r.entry.brand} · {itemSubtitle(r.entry.meta)}</div></td>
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
              ),
            )}
          </tbody>
        </table>
      </div>
      <AddBottle />
    </section>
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

function AddBottle() {
  const { addBottle, storage } = useStore();
  const sorted = useMemo(() => [...entries].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name)), []);
  const [open, setOpen] = useState(false);
  const [catalogId, setCatalogId] = useState(sorted[0]?.id ?? "");
  const [size, setSize] = useState(String(amount.sizeDefault));
  const [fill, setFill] = useState("100");
  const [price, setPrice] = useState("");
  const [rating, setRating] = useState<Rating>(3);
  const [availability, setAvailability] = useState<Availability>("open-to-trade");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = validate(size, fill, price);

  if (!open)
    return (
      <div style={{ marginTop: 12 }}>
        <button className="btn" onClick={() => setOpen(true)}>+ Add a {plugin.viz.itemNoun}</button>
      </div>
    );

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
      await addBottle(input);
      setOpen(false);
      setPrice("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
      <h3 style={{ marginBottom: 10 }}>Add a {plugin.viz.itemNoun}</h3>
      <div className="form-grid">
        <label className="field wide">
          {words.product}
          <select value={catalogId} onChange={(e) => setCatalogId(e.target.value)}>
            {sorted.map((e) => <option key={e.id} value={e.id}>{e.brand} — {e.name}</option>)}
          </select>
        </label>
        <label className="field">{amount.sizeLabel}<input inputMode="numeric" value={size} onChange={(e) => setSize(e.target.value)} /></label>
        <label className="field">{amount.fillLabel}<input inputMode="numeric" value={fill} onChange={(e) => setFill(e.target.value)} /></label>
        <label className="field">Your price ($, optional)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className="field">
          Trade status
          <select value={availability} onChange={(e) => setAvailability(e.target.value as Availability)}>
            {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <div className="field">Your rating<Stars value={rating} label="Your rating" onChange={setRating} /></div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={submit} disabled={!!invalid || busy || storage === "loading"}>{busy ? "Saving…" : `Add to ${words.shelf}`}</button>
        <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
        {(invalid || error) && <span className="subtle" style={{ color: "var(--bad)" }}>{error ?? invalid}</span>}
      </div>
    </div>
  );
}
