/**
 * Team review queue: listings the photo scan couldn't verify on its own.
 *
 * GET              all reviews for the category (with photos)
 * POST   review    send one to the team (saved, and the team is pinged)
 * PATCH  {id, status, teamNote}   the team's decision
 *
 * Saved in Supabase (table bottle_reviews, db/supabase.sql) when it's set up.
 * Otherwise POST only validates and answers saved: false with the review, and
 * the browser keeps the queue itself. If REVIEW_WEBHOOK_URL is set (a Slack
 * incoming webhook, or anything that takes {"text": ...}), each review saved
 * to Supabase is posted there.
 */
import type { PhotoCheck } from "@qzips/core";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CATEGORY_HEADER, DB_SCHEMA } from "@/lib/db-schema";
import { DEFAULT_CATEGORY, isCategoryId } from "@/lib/categories";
import { PhotoCheckSchema } from "@/lib/photo-check-schema";
import { allow, readJson } from "@/lib/rate-limit";
import { MAX_REVIEW_PHOTO_CHARS, MAX_REVIEW_PHOTOS, type BottleReview } from "@/lib/review-types";
import { catalogFor, entryTitle } from "@/lib/server-catalog";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
const MAX_BODY = MAX_REVIEW_PHOTOS * MAX_REVIEW_PHOTO_CHARS + 50_000;

const TABLE = "bottle_reviews";

const Review = z.object({
  id: z.string().min(1).max(100),
  itemId: z.string().min(1).max(50),
  ownerId: z.string().min(1).max(50),
  listing: z.object({ catalogId: z.string().min(1).max(50), size: z.number().positive(), fill: z.number().min(0).max(1) }),
  reasons: z.array(z.string().max(500)).max(30),
  check: PhotoCheckSchema.optional(),
  photos: z.array(z.string().regex(/^\/9j\//, "photos must be JPEG").max(MAX_REVIEW_PHOTO_CHARS)).min(1).max(MAX_REVIEW_PHOTOS),
  sellerNote: z.string().max(2000).optional(),
});

const Decision = z.object({
  id: z.string().min(1),
  status: z.enum(["approved", "rejected"]),
  teamNote: z.string().max(2000).optional(),
});

const categoryOf = (req: NextRequest) => {
  const c = req.headers.get(CATEGORY_HEADER) ?? DEFAULT_CATEGORY;
  return isCategoryId(c) ? c : null;
};

type Row = { review_id: string; category: string; status: string; data: Omit<BottleReview, "photos">; photos: string[] | null; decided_at: string | null };
const fromRow = (r: Row): BottleReview => ({ ...r.data, photos: r.photos ?? [], status: r.status as BottleReview["status"] });

export async function GET(req: NextRequest) {
  const category = categoryOf(req);
  if (!category) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const db = supabaseServer();
  if (!db) return NextResponse.json({ configured: false, reviews: [] });
  const { data, error } = await db.from(TABLE).select("*").eq("category", category).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ configured: true, reviews: (data as Row[]).map(fromRow) });
}

/** Slack treats <, > and & as markup (<!channel>, links): escape what people typed. */
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function notifyTeam(review: BottleReview, origin: string): Promise<boolean> {
  const url = process.env.REVIEW_WEBHOOK_URL;
  if (!url) return false;
  const amount = review.category === "wine"
    ? `${review.listing.size} bottle(s), condition ${Math.round(review.listing.fill * 100)}%`
    : `${review.listing.size} ml, ${Math.round(review.listing.fill * 100)}% full`;
  const text = [
    `New ${review.category} listing to verify: ${esc(review.title)} (${amount}), ${review.photos.length} photo(s).`,
    review.reasons.length ? `Why: ${esc(review.reasons.join("; "))}` : "",
    review.sellerNote ? `Seller says: ${esc(review.sellerNote)}` : "",
    `Review it: ${origin}/review`,
  ].filter(Boolean).join("\n");
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const category = categoryOf(req);
  if (!category) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  let raw: unknown;
  try {
    raw = await readJson(req, MAX_BODY);
  } catch {
    return NextResponse.json({ error: "Too large: send fewer or smaller photos" }, { status: 413 });
  }
  const parsed = Review.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Bad request: " + parsed.error.issues[0]?.message }, { status: 400 });
  const input = parsed.data;
  const schema = DB_SCHEMA[category];
  if (input.listing.size > schema.sizeMax || (schema.integerSize && !Number.isInteger(input.listing.size)))
    return NextResponse.json({ error: "Bad request: listing size" }, { status: 400 });
  // The title comes from the catalog, never from the browser.
  const entry = catalogFor(category).get(input.listing.catalogId);
  if (!entry) return NextResponse.json({ error: "Unknown catalog item" }, { status: 400 });
  if (!allow(req, "reviews", 20, 10 * 60_000)) return NextResponse.json({ error: "Too many requests. Try again in a few minutes." }, { status: 429 });

  const review: BottleReview = {
    ...input,
    check: input.check as PhotoCheck | undefined,
    title: entryTitle(entry),
    category,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  const db = supabaseServer();
  if (!db) return NextResponse.json({ saved: false, notified: false, review });

  let owner: number, itemId: number;
  try {
    owner = toDbId(review.ownerId);
    itemId = toDbId(review.itemId);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  // The bottle must exist, belong to that collector and be listed as described.
  const { data: bottle, error: bErr } = await db.from(schema.inventory).select("*").eq(schema.id, itemId).maybeSingle();
  if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });
  const b = bottle as Record<string, number | string> | null;
  if (!b || Number(b.user_id) !== owner) return NextResponse.json({ error: "Bottle not found" }, { status: 404 });
  if (String(b[schema.item]) !== review.listing.catalogId || Number(b[schema.size]) !== review.listing.size || Math.abs(Number(b[schema.fill]) - review.listing.fill * 100) > 0.5)
    return NextResponse.json({ error: "The listing changed: reload and try again" }, { status: 409 });
  // One open review per bottle.
  const { data: open, error: oErr } = await db.from(TABLE).select("review_id").eq("category", category).eq("item_id", review.itemId).eq("status", "pending").limit(1);
  if (oErr) return NextResponse.json({ error: oErr.message }, { status: 500 });
  if (open?.length) return NextResponse.json({ error: "Our team is already checking this one" }, { status: 409 });
  // A check saved by /api/vision is taken from the server, not from the browser.
  if (review.check?.id) {
    const { data: c } = await db.from("photo_checks").select("data").eq("check_id", review.check.id).maybeSingle();
    review.check = c ? ((c as { data: PhotoCheck }).data) : undefined;
  } else {
    review.check = undefined;
  }

  const { photos, ...data } = review;
  const { error } = await db.from(TABLE).insert({
    review_id: review.id, category, item_id: review.itemId, owner_id: owner, status: "pending", data, photos, created_at: review.createdAt,
  });
  if (error) return NextResponse.json({ error: error.code === "23505" ? "Already sent" : error.message }, { status: error.code === "23505" ? 409 : 500 });
  const notified = await notifyTeam(review, req.nextUrl.origin);
  return NextResponse.json({ saved: true, notified, review });
}

export async function PATCH(req: NextRequest) {
  const category = categoryOf(req);
  if (!category) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const db = supabaseServer();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const parsed = Decision.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request: " + parsed.error.issues[0]?.message }, { status: 400 });
  const { id, status, teamNote } = parsed.data;
  const { data: rows, error: readErr } = await db.from(TABLE).select("data, status").eq("review_id", id).eq("category", category).limit(1);
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  if (!rows?.length) return NextResponse.json({ error: "review not found" }, { status: 404 });
  if ((rows[0] as { status: string }).status !== "pending") return NextResponse.json({ error: "Already decided" }, { status: 409 });
  const decidedAt = new Date().toISOString();
  const data = { ...(rows[0]!.data as object), status, teamNote, decidedAt };
  // Only a pending review can be decided (no flipping a rejection later).
  const { data: updated, error } = await db
    .from(TABLE)
    .update({ status, data, decided_at: decidedAt })
    .eq("review_id", id)
    .eq("category", category)
    .eq("status", "pending")
    .select("review_id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!updated?.length) return NextResponse.json({ error: "Already decided" }, { status: 409 });
  return NextResponse.json({ ok: true, decidedAt });
}
