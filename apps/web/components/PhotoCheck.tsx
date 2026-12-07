"use client";

import type { PhotoCheck } from "@qzips/core";
import { useRef, useState } from "react";
import { ui } from "@/lib/category";
import { readPhoto, type Photo } from "@/lib/vision";
import { VERIFY_CONFIG } from "@/lib/verify-config";

const cfg = VERIFY_CONFIG[ui.id];
const MAX = 4;

/** Take or choose up to four photos, with thumbnails. */
export function PhotoPicker({ photos, onChange, disabled }: { photos: Photo[]; onChange: (p: Photo[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    // Read each file on its own, so one bad photo doesn't drop the good ones.
    const results = await Promise.allSettled([...files].slice(0, MAX - photos.length).map(readPhoto));
    const read = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) setError((failed.reason as Error).message);
    if (files.length > MAX - photos.length) setError(`Up to ${MAX} photos`);
    if (read.length) onChange([...photos, ...read]);
    if (input.current) input.current.value = "";
  };
  const remove = (i: number) => {
    URL.revokeObjectURL(photos[i]!.preview);
    onChange(photos.filter((_, j) => j !== i));
  };
  return (
    <div className="photo-picker">
      <ul className="photo-tips subtle">
        {cfg.photoTips.map((t) => <li key={t}>{t}</li>)}
      </ul>
      <div className="row" style={{ gap: 8 }}>
        {photos.map((p, i) => (
          <span key={p.preview} className="photo-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt={`Photo ${i + 1}`} />
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => remove(i)} disabled={disabled}>✕</button>
          </span>
        ))}
        {photos.length < MAX && (
          <label className={`photo-add ${disabled ? "disabled" : ""}`}>
            <input ref={input} type="file" accept="image/*" multiple hidden disabled={disabled} onChange={(e) => add(e.target.files)} />
            <span aria-hidden>📷</span>
            <span>{photos.length ? "Add another" : "Take or choose photos"}</span>
          </label>
        )}
      </div>
      {error && <span className="subtle" style={{ color: "var(--bad)" }}>{error}</span>}
    </div>
  );
}

const AUTH_COPY: Record<PhotoCheck["authenticity"], { label: string; cls: string }> = {
  "no-concerns": { label: "No signs of a fake", cls: "ok" },
  concerns: { label: "Possible concerns", cls: "warn" },
  "cannot-tell": { label: "Can't tell from these photos", cls: "unsure" },
};

/** Short verdict pill for a check. */
export function CheckPill({ check }: { check: PhotoCheck }) {
  const serious = check.flags.some((f) => f.severity === "serious");
  const a = serious ? { label: "Needs a closer look", cls: "bad" } : AUTH_COPY[check.authenticity];
  return <span className={`check-pill ${a.cls}`} title={`Photo check, ${new Date(check.checkedAt).toLocaleDateString()}`}>{a.cls === "ok" ? "✓" : "!"} {a.label}</span>;
}

/** What the photo check found, in full. */
export function CheckReport({ check, showFill = true }: { check: PhotoCheck; showFill?: boolean }) {
  const fillWord = ui.id === "wine" ? "Condition" : "Fill";
  return (
    <div className="check-report">
      <div className="row" style={{ gap: 8 }}>
        <CheckPill check={check} />
        <span className="subtle">AI photo check: advice only, a person makes the call</span>
      </div>
      {check.flags.length > 0 && (
        <ul className="check-flags">
          {check.flags.map((f) => (
            <li key={f.issue} className={f.severity}>
              <b>{f.severity === "serious" ? "Serious" : f.severity === "warning" ? "Check" : "Note"}:</b> {f.issue}
            </li>
          ))}
        </ul>
      )}
      <dl className="check-facts">
        {check.labelText && <><dt>Label reads</dt><dd>“{check.labelText}”</dd></>}
        {check.batchCode && <><dt>Batch code</dt><dd className="tabular">{check.batchCode}</dd></>}
        {check.sizeEstimate !== undefined && <><dt>{ui.id === "wine" ? "Bottles seen" : "Size on label"}</dt><dd className="tabular">{check.sizeEstimate}{ui.id === "wine" ? "" : " ml"}</dd></>}
        {showFill && check.fillEstimate !== undefined && (
          <><dt>{fillWord} from photos</dt><dd>about {Math.round(check.fillEstimate * 100)}% <span className="subtle">· {check.fillReasoning}</span></dd></>
        )}
        {check.photoIssues.length > 0 && <><dt>Couldn't see</dt><dd className="subtle">{check.photoIssues.join("; ")}</dd></>}
      </dl>
    </div>
  );
}
