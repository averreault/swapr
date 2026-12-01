import { NextResponse } from "next/server";
import { bottleFromDb, swipeFromDb, tradeFromDb, type DbBottle, type DbSwipe, type DbTrade } from "@/lib/db-rows";
import { supabaseServer } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/** Everything the app needs on load. `configured: false` = no Supabase keys. */
export async function GET() {
  const db = supabaseServer();
  if (!db) return NextResponse.json({ configured: false });
  const [bottles, swipes, trades] = await Promise.all([
    db.from("collection").select("*").order("bottle_id"),
    db.from("swipes").select("*").order("decided_at"),
    db.from("trades").select("*").order("created_at", { ascending: false }),
  ]);
  const err = bottles.error ?? swipes.error ?? trades.error;
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });
  return NextResponse.json({
    configured: true,
    inventory: (bottles.data as DbBottle[]).map(bottleFromDb),
    swipes: (swipes.data as DbSwipe[]).map(swipeFromDb),
    trades: (trades.data as DbTrade[]).map(tradeFromDb),
  });
}
