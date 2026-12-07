/**
 * Requests for items missing from the catalog.
 *
 * GET              all requests for the category
 * POST   request   send one to the team
 * PATCH  {id, status, teamNote}   the team's answer (added / declined)
 *
 * Saved in Supabase (table item_requests, db/supabase.sql) when it's set up.
 * Otherwise POST only validates and answers saved: false with the request,
 * and the browser keeps the list itself. Requests saved to Supabase are also
 * posted to REVIEW_WEBHOOK_URL, if set.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { DEFAULT_CATEGORY, isCategoryId } from "@/lib/categories";
import { CATEGORY_HEADER } from "@/lib/db-schema";
import { MAX_REQUEST_PHOTO_CHARS, MAX_REQUEST_PHOTOS, type ItemRequest } from "@/lib/item-request-types";
import { allow, readJson } from "@/lib/rate-limit";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
const TABLE = "item_requests";
const MAX_BODY = MAX_REQUEST_PHOTOS * MAX_REQUEST_PHOTO_CHARS + 20_000;

const text = (max: number) => z.string().trim().max(max);
const Request = z.object({
  id: z.string().min(1).max(100),
  userId: z.string().min(1).max(50),
  brand: text(120).min(1, "brand is required"),
  name: text(160).min(1, "name is required"),
  detail: text(60).optional(),
  sizeMl: z.number().int().min(1).max(20_000).optional(),
  note: text(2000).optional(),
  photos: z.array(z.string().regex(/^\/9j\//, "photos must be JPEG").max(MAX_REQUEST_PHOTO_CHARS)).max(MAX_REQUEST_PHOTOS),
});
const Decision = z.object({ id: z.string().min(1), status: z.enum(["added", "declined"]), teamNote: text(2000).optional() });

const categoryOf = (req: NextRequest) => {
  const c = req.headers.get(CATEGORY_HEADER) ?? DEFAULT_CATEGORY;
  return isCategoryId(c) ? c : null;
};
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Row = { status: string; data: Omit<ItemRequest, "photos">; photos: string[] | null };
const fromRow = (r: Row): ItemRequest => ({ ...r.data, photos: r.photos ?? [], status: r.status as ItemRequest["status"] });

export async function GET(req: NextRequest) {
  const category = categoryOf(req);
  if (!category) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const db = supabaseServer();
  if (!db) return NextResponse.json({ configured: false, requests: [] });
  const { data, error } = await db.from(TABLE).select("status, data, photos").eq("category", category).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ configured: true, requests: (data as Row[]).map(fromRow) });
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
  const parsed = Request.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Bad request: " + parsed.error.issues[0]?.message }, { status: 400 });
  if (!allow(req, "item-requests", 10, 10 * 60_000)) return NextResponse.json({ error: "Too many requests. Try again in a few minutes." }, { status: 429 });
  const input = parsed.data;
  const request: ItemRequest = {
    ...input,
    detail: input.detail || undefined,
    note: input.note || undefined,
    category,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  const db = supabaseServer();
  if (!db) return NextResponse.json({ saved: false, notified: false, request });
  let user: number;
  try {
    user = toDbId(request.userId);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  const { photos, ...data } = request;
  const { error } = await db.from(TABLE).insert({ request_id: request.id, category, user_id: user, status: "pending", data, photos, created_at: request.createdAt });
  if (error) return NextResponse.json({ error: error.code === "23505" ? "Already sent" : error.message }, { status: error.code === "23505" ? 409 : 500 });

  let notified = false;
  const url = process.env.REVIEW_WEBHOOK_URL;
  if (url) {
    const what = [request.brand, request.name, request.detail, request.sizeMl ? `${request.sizeMl} ml` : ""].filter(Boolean).join(" · ");
    const body = [`New ${category} catalog request: ${esc(what)}`, request.note ? `Note: ${esc(request.note)}` : "", `Answer it: ${req.nextUrl.origin}/review`].filter(Boolean).join("\n");
    notified = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: body }) }).then((r) => r.ok, () => false);
  }
  return NextResponse.json({ saved: true, notified, request });
}

export async function PATCH(req: NextRequest) {
  const category = categoryOf(req);
  if (!category) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const db = supabaseServer();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const parsed = Decision.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { id, status, teamNote } = parsed.data;
  const { data: rows, error: readErr } = await db.from(TABLE).select("data, status").eq("request_id", id).eq("category", category).limit(1);
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  if (!rows?.length) return NextResponse.json({ error: "request not found" }, { status: 404 });
  if ((rows[0] as Row).status !== "pending") return NextResponse.json({ error: "Already answered" }, { status: 409 });
  const decidedAt = new Date().toISOString();
  const data = { ...(rows[0] as Row).data, status, teamNote: teamNote || undefined, decidedAt };
  const { data: updated, error } = await db
    .from(TABLE)
    .update({ status, data, decided_at: decidedAt })
    .eq("request_id", id)
    .eq("category", category)
    .eq("status", "pending")
    .select("request_id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!updated?.length) return NextResponse.json({ error: "Already answered" }, { status: 409 });
  return NextResponse.json({ ok: true, decidedAt });
}
