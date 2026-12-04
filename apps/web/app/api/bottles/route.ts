import { NextResponse, type NextRequest } from "next/server";
import { bottleFromDb, bottleToDb, type DbBottle } from "@/lib/db-rows";
import { schemaFor } from "@/lib/db-schema";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

const notConfigured = () => NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
const bad = (e: unknown) => NextResponse.json({ error: (e as Error).message }, { status: 400 });
const unknownCategory = () => NextResponse.json({ error: "unknown category" }, { status: 400 });

/** Add an inventory row (no id) or update one. Returns the saved row. */
export async function POST(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const s = schemaFor(req);
  if (!s) return unknownCategory();
  let row;
  try {
    row = bottleToDb(s, await req.json());
  } catch (e) {
    return bad(e);
  }
  const q = row[s.id] ? db.from(s.inventory).upsert(row) : db.from(s.inventory).insert(row);
  const { data, error } = await q.select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(bottleFromDb(s, data as DbBottle));
}

export async function DELETE(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const s = schemaFor(req);
  if (!s) return unknownCategory();
  let id;
  try {
    id = toDbId(req.nextUrl.searchParams.get("id") ?? "");
  } catch (e) {
    return bad(e);
  }
  const { error } = await db.from(s.inventory).delete().eq(s.id, id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
