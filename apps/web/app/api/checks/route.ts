/**
 * Photo checks attached to bottles, saved on the server so the other side of
 * a trade and the hub see the same verification as the seller.
 *
 * GET              the latest check of each bottle in the category
 * POST {checkId, itemId}   attach a check /api/vision saved to a bottle
 *
 * The browser only ever sends a check's id: the findings come from the row
 * /api/vision wrote, so they can't be edited on the way. Without Supabase,
 * GET answers configured: false and the browser keeps checks itself.
 */
import type { PhotoCheck } from "@qzips/core";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { schemaFor } from "@/lib/db-schema";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
const TABLE = "photo_checks";
/** A check must be attached soon after it ran (the scan, then "Add"). */
const ATTACH_WINDOW_MS = 6 * 60 * 60_000;

const categoryOf = (req: NextRequest) => req.headers.get("x-swapr-category") ?? "fragrance";

export async function GET(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return NextResponse.json({ configured: false, checks: {} });
  if (!schemaFor(req)) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const { data, error } = await db
    .from(TABLE)
    .select("item_id, data, created_at")
    .eq("category", categoryOf(req))
    .not("item_id", "is", null)
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const checks: Record<string, PhotoCheck> = {};
  for (const r of data as { item_id: string; data: PhotoCheck }[]) checks[r.item_id] = r.data;
  return NextResponse.json({ configured: true, checks });
}

const Attach = z.object({ checkId: z.string().min(1).max(100), itemId: z.string().min(1).max(50) });

export async function POST(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const s = schemaFor(req);
  if (!s) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const parsed = Attach.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { checkId, itemId } = parsed.data;
  let id: number;
  try {
    id = toDbId(itemId);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const [check, bottle] = await Promise.all([
    db.from(TABLE).select("item_id, created_at, stage").eq("check_id", checkId).eq("category", categoryOf(req)).maybeSingle(),
    db.from(s.inventory).select("user_id").eq(s.id, id).maybeSingle(),
  ]);
  if (check.error || bottle.error) return NextResponse.json({ error: (check.error ?? bottle.error)!.message }, { status: 500 });
  if (!check.data) return NextResponse.json({ error: "Photo check not found" }, { status: 404 });
  if (!bottle.data) return NextResponse.json({ error: "Bottle not found" }, { status: 404 });
  const row = check.data as { item_id: string | null; created_at: string; stage: string };
  if (row.stage !== "listing") return NextResponse.json({ error: "Only a listing check can be attached to a bottle" }, { status: 409 });
  if (row.item_id && row.item_id !== itemId) return NextResponse.json({ error: "That photo check belongs to another bottle" }, { status: 409 });
  if (Date.now() - new Date(row.created_at).getTime() > ATTACH_WINDOW_MS) return NextResponse.json({ error: "That photo check is too old: scan again" }, { status: 409 });

  const { error } = await db.from(TABLE).update({ item_id: itemId, owner_id: (bottle.data as { user_id: number }).user_id }).eq("check_id", checkId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
