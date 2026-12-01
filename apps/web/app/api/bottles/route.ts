import { NextResponse, type NextRequest } from "next/server";
import { bottleFromDb, bottleToDb, type DbBottle } from "@/lib/db-rows";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

const notConfigured = () => NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
const bad = (e: unknown) => NextResponse.json({ error: (e as Error).message }, { status: 400 });

/** Add a bottle (no bottle_id) or update one. Returns the saved row. */
export async function POST(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  let row;
  try {
    row = bottleToDb(await req.json());
  } catch (e) {
    return bad(e);
  }
  const q = row.bottle_id ? db.from("collection").upsert(row) : db.from("collection").insert(row);
  const { data, error } = await q.select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(bottleFromDb(data as DbBottle));
}

export async function DELETE(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  let id;
  try {
    id = toDbId(req.nextUrl.searchParams.get("id") ?? "");
  } catch (e) {
    return bad(e);
  }
  const { error } = await db.from("collection").delete().eq("bottle_id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
