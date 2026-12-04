import { NextResponse, type NextRequest } from "next/server";
import { swipeToDb } from "@/lib/db-rows";
import { schemaFor } from "@/lib/db-schema";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

const notConfigured = () => NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
const bad = (e: unknown) => NextResponse.json({ error: (e as Error).message }, { status: 400 });

/** Record a swipe (one per user per proposal; a new decision replaces the old). */
export async function POST(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const s = schemaFor(req);
  if (!s) return bad(new Error("unknown category"));
  let row;
  try {
    row = swipeToDb(await req.json());
  } catch (e) {
    return bad(e);
  }
  const { error } = await db.from(s.swipes).upsert(row);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Undo a swipe. */
export async function DELETE(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const s = schemaFor(req);
  if (!s) return bad(new Error("unknown category"));
  const key = req.nextUrl.searchParams.get("key");
  let user;
  try {
    user = toDbId(req.nextUrl.searchParams.get("user") ?? "");
    if (!key) throw new Error("key is required");
  } catch (e) {
    return bad(e);
  }
  const { error } = await db.from(s.swipes).delete().eq("user_id", user).eq("proposal_key", key);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
