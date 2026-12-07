"use client";
/**
 * Browser side of verification: is a bottle verified, and the team review
 * queue for the ones that aren't.
 *
 * A bottle is verified when its latest photo check verifies what's listed now
 * (core's verifyListing), or when the team approved exactly what's listed now.
 * Editing the size or fill after that needs a new scan or review.
 *
 * Reviews go to /api/reviews (Supabase, plus a ping to the team). Without
 * Supabase they're kept in this browser, like the rest of the demo.
 */
import { verifyListing, type ListingVerification, type OwnedItem, type PhotoCheck } from "@qzips/core";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { plugin, ui } from "./category";
import { CATEGORY_HEADER } from "./db-schema";
import { LOCAL_KEYS } from "./local-keys";
import type { BottleReview, ReviewStatus } from "./review-types";
import { VERIFY_CONFIG } from "./verify-config";

const cfg = VERIFY_CONFIG[ui.id];

/** Can this photo check verify this listing on its own? */
export function verifyItem(listing: { catalogId: string; size: number; fill: number }, check: PhotoCheck | undefined): ListingVerification {
  return verifyListing(listing, check, plugin.valuation, { sizeCheck: cfg.sizeCheck, fillWord: cfg.fillWord });
}

export type BottleStatusKind = "verified" | "team-verified" | "in-review" | "rejected" | "unverified";

export interface BottleStatus {
  kind: BottleStatusKind;
  /** The latest review for this bottle, if any. */
  review?: BottleReview;
  /** What the latest photo check says about the listing as it is now. */
  verification?: ListingVerification;
}

const sameListing = (a: { catalogId: string; size: number; fill: number }, b: { catalogId: string; size: number; fill: number }) =>
  a.catalogId === b.catalogId && Math.abs(a.size - b.size) < 1e-6 && Math.abs(a.fill - b.fill) < 0.005;

export function bottleStatus(item: OwnedItem, check: PhotoCheck | undefined, reviews: readonly BottleReview[]): BottleStatus {
  const listing = { catalogId: item.catalogId, size: item.size, fill: item.fill };
  const review = reviews.filter((r) => r.itemId === item.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const verification = check ? verifyItem(listing, check) : undefined;
  const current = review && sameListing(review.listing, listing);
  if (review?.status === "approved" && current) return { kind: "team-verified", review, verification };
  // A person's rejection stands for this listing: a later scan can't overturn
  // it. The seller changes the listing or sends new photos to the team.
  if (review?.status === "rejected" && current) return { kind: "rejected", review, verification };
  if (verification?.verdict === "verified") return { kind: "verified", review, verification };
  if (review?.status === "pending" && current) return { kind: "in-review", review, verification };
  return { kind: "unverified", review, verification };
}

// ---------------------------------------------------------------------------
// Review queue: one shared store, so the shelf, the nav and the team page agree.
// ---------------------------------------------------------------------------

interface QueueState {
  storage: "loading" | "supabase" | "browser";
  reviews: BottleReview[];
  error: string | null;
}

const KEY = LOCAL_KEYS.reviews;
let state: QueueState = { storage: "loading", reviews: [], error: null };
let started = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<QueueState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function readLocal(): BottleReview[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (r): r is BottleReview =>
        !!r && typeof r === "object" && typeof r.id === "string" && typeof r.itemId === "string" && !!r.listing && Array.isArray(r.photos) && Array.isArray(r.reasons) && typeof r.createdAt === "string",
    );
  } catch {
    return [];
  }
}
function writeLocal(reviews: BottleReview[]): string | null {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(reviews));
    return null;
  } catch {
    return "This browser couldn't store the photos; the review is kept until you reload.";
  }
}

const headers = { "content-type": "application/json", [CATEGORY_HEADER]: ui.id };

async function load() {
  let res: Response;
  try {
    res = await fetch("/api/reviews", { headers });
  } catch {
    // No API: keep the queue in this browser.
    return set({ storage: "browser", reviews: readLocal() });
  }
  const body = (await res.json().catch(() => ({}))) as { configured?: boolean; reviews?: BottleReview[]; error?: string };
  if (res.ok && body.configured) return set({ storage: "supabase", reviews: body.reviews ?? [] });
  if (res.ok) return set({ storage: "browser", reviews: readLocal() });
  // Supabase is set up but the load failed: don't quietly switch to this browser.
  set({ storage: "supabase", error: body.error ?? `Couldn't load reviews (${res.status})` });
}

export type NewReview = Omit<BottleReview, "id" | "category" | "status" | "createdAt" | "title">;

async function submit(input: NewReview): Promise<{ notified: boolean }> {
  if (state.reviews.some((r) => r.itemId === input.itemId && r.status === "pending" && sameListing(r.listing, input.listing)))
    throw new Error("Our team is already checking this one");
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(36).slice(2)}`;
  // The server checks it and sets the title and time (and saves it, with Supabase).
  const res = await fetch("/api/reviews", { method: "POST", headers, body: JSON.stringify({ ...input, id }) });
  const body = (await res.json().catch(() => ({}))) as { saved?: boolean; notified?: boolean; review?: BottleReview; error?: string };
  if (!res.ok || !body.review) throw new Error(body.error ?? `Couldn't send it to the team (${res.status})`);
  const reviews = [body.review, ...state.reviews];
  set({ reviews, error: body.saved ? null : writeLocal(reviews) });
  return { notified: !!body.notified };
}

/** Forget a removed bottle's reviews (browser only; the server keeps them for the record). */
export function forgetReviews(itemId: string) {
  if (state.storage !== "browser" || !state.reviews.some((r) => r.itemId === itemId)) return;
  const reviews = state.reviews.filter((r) => r.itemId !== itemId);
  set({ reviews, error: writeLocal(reviews) });
}

async function decide(id: string, status: Exclude<ReviewStatus, "pending">, teamNote?: string) {
  if (state.reviews.find((r) => r.id === id)?.status !== "pending") throw new Error("Already decided");
  let decidedAt = new Date().toISOString();
  if (state.storage === "supabase") {
    const res = await fetch("/api/reviews", { method: "PATCH", headers, body: JSON.stringify({ id, status, teamNote: teamNote || undefined }) });
    const body = (await res.json().catch(() => ({}))) as { decidedAt?: string; error?: string };
    if (!res.ok) throw new Error(body.error ?? `Couldn't save the decision (${res.status})`);
    decidedAt = body.decidedAt ?? decidedAt;
  }
  const reviews = state.reviews.map((r) => (r.id === id ? { ...r, status, teamNote: teamNote || undefined, decidedAt } : r));
  set({ reviews, error: state.storage === "browser" ? writeLocal(reviews) : null });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER_STATE: QueueState = { storage: "loading", reviews: [], error: null };

export function useReviews() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  useEffect(() => {
    if (started) return;
    started = true;
    void load();
  }, []);
  return { ...s, submit: useCallback(submit, []), decide: useCallback(decide, []) };
}
