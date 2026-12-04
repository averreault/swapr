import { NextResponse, type NextRequest } from "next/server";
import { bottleFromDb, swipeFromDb, tradeFromDb, type DbBottle, type DbSwipe, type DbTrade } from "@/lib/db-rows";
import { schemaFor } from "@/lib/db-schema";
import { supabaseServer } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/** Everything the app needs on load, for one category. `configured: false` = no Supabase keys. */
export async function GET(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return NextResponse.json({ configured: false });
  const s = schemaFor(req);
  if (!s) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const [bottles, swipes, trades] = await Promise.all([
    db.from(s.inventory).select("*").order(s.id),
    db.from(s.swipes).select("*").order("decided_at"),
    db.from(s.trades).select("*").order("created_at", { ascending: false }),
  ]);
  const err = bottles.error ?? swipes.error ?? trades.error;
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });
  return NextResponse.json({
    configured: true,
    inventory: (bottles.data as DbBottle[]).map((r) => bottleFromDb(s, r)),
    swipes: (swipes.data as DbSwipe[]).map(swipeFromDb),
    trades: (trades.data as DbTrade[]).map(tradeFromDb),
  });
}
