import { NextResponse, type NextRequest } from "next/server";
import { tradeToDb } from "@/lib/db-rows";
import { schemaFor } from "@/lib/db-schema";
import { supabaseServer } from "@/lib/supabase-server";

/** Create or update a trade (its full state, offer and history). */
export async function POST(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const s = schemaFor(req);
  if (!s) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  let row;
  try {
    row = tradeToDb(await req.json());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  const { error } = await db.from(s.trades).upsert(row);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
