/**
 * Team review queue: listings the photo scan couldn't verify on its own.
 *
 * GET              all reviews for the category (with photos)
 * POST   review    send one to the team (saved, and the team is pinged)
 * PATCH  {id, status, teamNote}   the team's decision
 *
 * Saved in Supabase (table bottle_reviews, db/supabase.sql) when it's set up;
 * otherwise POST only pings the team and answers saved: false, and the browser
 * keeps the queue itself. If REVIEW_WEBHOOK_URL is set (a Slack incoming
 * webhook, or anything that takes {"text": ...}), each new review is posted there.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CATEGORY_HEADER } from "@/lib/db-schema";
import { DEFAULT_CATEGORY, isCategoryId } from "@/lib/categories";
import { MAX_REVIEW_PHOTO_CHARS, MAX_REVIEW_PHOTOS, type BottleReview } from "@/lib/review-types";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

const TABLE = "bottle_reviews";

const Review = z.object({
  id: z.string().min(1).max(100),
  itemId: z.string().min(1).max(50),
  ownerId: z.string().min(1).max(50),
  title: z.string().max(300),
  listing: z.object({ catalogId: z.string(), size: z.number(), fill: z.number().min(0).max(1) }),
  reasons: z.array(z.string().max(500)).max(30),
  check: z.record(z.string(), z.unknown()).optional(),
  photos: z.array(z.string().min(1).max(MAX_REVIEW_PHOTO_CHARS)).max(MAX_REVIEW_PHOTOS),
  sellerNote: z.string().max(2000).optional(),
  createdAt: z.string(),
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

async function notifyTeam(review: BottleReview, origin: string): Promise<boolean> {
  const url = process.env.REVIEW_WEBHOOK_URL;
  if (!url) return false;
  const amount = review.category === "wine"
    ? `${review.listing.size} bottle(s), condition ${Math.round(review.listing.fill * 100)}%`
    : `${review.listing.size} ml, ${Math.round(review.listing.fill * 100)}% full`;
  const text = [
    `New ${review.category} listing to verify: ${review.title} (${amount}), ${review.photos.length} photo(s).`,
    review.reasons.length ? `Why: ${review.reasons.join("; ")}` : "",
    review.sellerNote ? `Seller says: ${review.sellerNote}` : "",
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
  const parsed = Review.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request: " + parsed.error.issues[0]?.message }, { status: 400 });
  const review: BottleReview = { ...(parsed.data as Omit<BottleReview, "category" | "status">), category, status: "pending" };

  const db = supabaseServer();
  let saved = false;
  if (db) {
    let owner: number;
    try {
      owner = toDbId(review.ownerId);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
    const { photos, ...data } = review;
    const { error } = await db.from(TABLE).insert({
      review_id: review.id, category, item_id: review.itemId, owner_id: owner, status: "pending", data, photos, created_at: review.createdAt,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    saved = true;
  }
  const notified = await notifyTeam(review, req.nextUrl.origin);
  return NextResponse.json({ saved, notified });
}

export async function PATCH(req: NextRequest) {
  const category = categoryOf(req);
  if (!category) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const db = supabaseServer();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const parsed = Decision.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request: " + parsed.error.issues[0]?.message }, { status: 400 });
  const { id, status, teamNote } = parsed.data;
  const { data: rows, error: readErr } = await db.from(TABLE).select("data").eq("review_id", id).eq("category", category).limit(1);
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  if (!rows?.length) return NextResponse.json({ error: "review not found" }, { status: 404 });
  const decidedAt = new Date().toISOString();
  const data = { ...(rows[0]!.data as object), status, teamNote, decidedAt };
  const { error } = await db.from(TABLE).update({ status, data, decided_at: decidedAt }).eq("review_id", id).eq("category", category);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, decidedAt });
}
