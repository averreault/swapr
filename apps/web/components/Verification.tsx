"use client";

import type { ListingVerification } from "@qzips/core";
import type { BottleStatus } from "@/lib/reviews";

const STATUS_COPY: Record<BottleStatus["kind"], { label: string; cls: string; title: string }> = {
  verified: { label: "✓ Verified", cls: "ok", title: "The photo scan shows this item with the amount listed" },
  "team-verified": { label: "✓ Verified by our team", cls: "ok", title: "Our team checked the photos by hand" },
  "in-review": { label: "⏳ With our team", cls: "warn", title: "The scan couldn't verify it, so our team is checking the photos by hand" },
  rejected: { label: "✕ Not verified", cls: "bad", title: "Our team couldn't verify it from the photos" },
  unverified: { label: "Not verified", cls: "unsure", title: "Scan it to verify it" },
};

/** Verification status pill for a bottle. */
export function VerifyPill({ status }: { status: BottleStatus }) {
  const c = STATUS_COPY[status.kind];
  return <span className={`check-pill ${c.cls}`} title={c.title}>{c.label}</span>;
}

/**
 * The scan's verdict on a listing: verified, or why it needs a person.
 * `pending` says what happens next when it needs one.
 */
export function VerdictBox({ v, noun, pending }: { v: ListingVerification; noun: string; pending: string }) {
  if (v.verdict === "verified")
    return (
      <div className="hub-verdict ok">
        <b>✓ Verified: the right {noun}, with the amount you listed</b>
        {v.notes.length > 0 && <ul>{v.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      </div>
    );
  return (
    <div className="hub-verdict warn">
      <b>We couldn't verify this from the photos</b>
      <ul>{v.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <div className="subtle">{pending}</div>
    </div>
  );
}
