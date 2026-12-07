import { NextResponse, type NextRequest } from "next/server";
import { bottleFromDb, bottleToDb, CLOSED_FILTER, type DbBottle } from "@/lib/db-rows";
import { CATEGORY_HEADER, schemaFor, type DbSchema } from "@/lib/db-schema";
import { supabaseServer, toDbId } from "@/lib/supabase-server";
import type { SupabaseClient } from "@supabase/supabase-js";

const notConfigured = () => NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
const bad = (e: unknown) => NextResponse.json({ error: (e as Error).message }, { status: 400 });
const unknownCategory = () => NextResponse.json({ error: "unknown category" }, { status: 400 });

/** Is this bottle in a trade that isn't over? (Its details are locked until then.) */
async function inOpenTrade(db: SupabaseClient, s: DbSchema, id: number) {
  const { data, error } = await db.from(s.trades).select("trade_id").not("state", "in", CLOSED_FILTER).or(`bottle_a.eq.${id},bottle_b.eq.${id}`).limit(1);
  if (error) throw new Error(error.message);
  return !!data?.length;
}

/**
 * Add an inventory row (no id) or update one. Returns the saved row. An
 * update never changes who owns the bottle (only a completed trade does),
 * and a bottle in an open trade keeps its item, size and fill.
 */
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
  const id = row[s.id] as number | undefined;
  if (!id) {
    const { data, error } = await db.from(s.inventory).insert(row).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(bottleFromDb(s, data as DbBottle));
  }

  const { data: current, error: readErr } = await db.from(s.inventory).select("*").eq(s.id, id).maybeSingle();
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "That bottle no longer exists" }, { status: 404 });
  const cur = current as DbBottle;
  if (String(cur.user_id) !== String(row.user_id)) return NextResponse.json({ error: "That bottle belongs to someone else now" }, { status: 409 });
  const amountChanged = [s.item, s.size, s.fill].some((k) => Number(cur[k]) !== Number(row[k]));
  try {
    if (amountChanged && (await inOpenTrade(db, s, id))) return NextResponse.json({ error: "This bottle is in a trade, so its details are locked" }, { status: 409 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  const { user_id: _owner, [s.id]: _id, ...changes } = row;
  const { data, error } = await db.from(s.inventory).update(changes).eq(s.id, id).select().single();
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
  try {
    if (await inOpenTrade(db, s, id)) return NextResponse.json({ error: "This bottle is in a trade. Cancel or finish the trade first." }, { status: 409 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  const { error } = await db.from(s.inventory).delete().eq(s.id, id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Its photo checks go with it (reviews stay, as the team's record).
  await db.from("photo_checks").delete().eq("category", req.headers.get(CATEGORY_HEADER) ?? "fragrance").eq("item_id", String(id));
  return NextResponse.json({ ok: true });
}
