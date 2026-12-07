/**
 * Create or update a trade.
 *
 * The browser sends the trade with its full history; the server never takes
 * its state on trust. A new trade must be fresh (matched, no history, both
 * bottles owned by their parties). An update must extend the stored history
 * with legal steps (core's replayTrade), which the server re-applies itself:
 * a client that's out of date gets 409 instead of overwriting newer state.
 * Each bottle can be committed (agreed and on) to one trade at a time, and a
 * completed trade hands each bottle to its new owner.
 */
import { COMMITTED_STATES, isClosed, isCommitted, newTrade, proposalKey, replayTrade, TradeTransitionError, type Trade } from "@qzips/core";
import { NextResponse, type NextRequest } from "next/server";
import { tradeToDb, type DbTrade } from "@/lib/db-rows";
import { schemaFor } from "@/lib/db-schema";
import type { StoredTrade } from "@/lib/persistence";
import { readJson } from "@/lib/rate-limit";
import { supabaseServer, toDbId } from "@/lib/supabase-server";

const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function POST(req: NextRequest) {
  const db = supabaseServer();
  if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  const s = schemaFor(req);
  if (!s) return bad("unknown category");

  let body: StoredTrade;
  try {
    body = (await readJson(req, 1_000_000)) as StoredTrade;
  } catch {
    return bad("Bad request");
  }
  const incoming = body?.trade;
  if (!incoming || typeof incoming.id !== "string" || !Array.isArray(incoming.history) || !body.proposal || typeof body.proposal.key !== "string")
    return bad("trade and proposal are required");

  const { data: storedRow, error: readErr } = await db.from(s.trades).select("data, state").eq("trade_id", incoming.id).maybeSingle();
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  const stored = (storedRow as Pick<DbTrade, "data" | "state"> | null)?.data;

  let trade: Trade;
  try {
    if (!stored || (stored.state === "cancelled" && incoming.history.length === 0)) {
      // A new trade (or a fresh one replacing a cancelled one): rebuild it ourselves.
      const key = proposalKey(incoming.itemA, incoming.itemB);
      if (incoming.history.length || incoming.state !== "matched") return conflict("A new trade must start unmatched");
      if (incoming.id !== `t-${body.originKey ?? key}` || incoming.partyA === incoming.partyB) return bad("Bad trade");
      trade = newTrade(incoming.id, { userId: incoming.partyA, itemId: incoming.itemA }, { userId: incoming.partyB, itemId: incoming.itemB });
    } else {
      trade = replayTrade(stored, incoming);
    }
  } catch (e) {
    if (e instanceof TradeTransitionError) return conflict(`${e.message}. Reload to see the latest.`);
    throw e;
  }

  let a: number, b: number;
  try {
    a = toDbId(trade.itemA);
    b = toDbId(trade.itemB);
    toDbId(trade.partyA);
    toDbId(trade.partyB);
  } catch (e) {
    return bad((e as Error).message);
  }
  const wasCompleted = stored?.state === "completed";
  const wasCommitted = !!stored && isCommitted(stored.state);

  // While a trade is open (and as it completes), both bottles must still be with their owners.
  if (!isClosed(trade.state) || (trade.state === "completed" && !wasCompleted)) {
    const { data: rows, error } = await db.from(s.inventory).select(`${s.id}, user_id`).in(s.id, [a, b]);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const owner = new Map((rows as unknown as Record<string, number>[]).map((r) => [String(r[s.id]), String(r.user_id)]));
    if (owner.get(trade.itemA) !== trade.partyA || owner.get(trade.itemB) !== trade.partyB) return conflict("One of these bottles is no longer listed by its owner");
  }

  // A bottle can be promised to one trade at a time.
  if (isCommitted(trade.state) && !wasCommitted) {
    const { data: clash, error } = await db
      .from(s.trades)
      .select("trade_id")
      .neq("trade_id", trade.id)
      .in("state", [...COMMITTED_STATES])
      .or(`bottle_a.in.(${a},${b}),bottle_b.in.(${a},${b})`)
      .limit(1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (clash?.length) return conflict("One of these bottles is already promised in another trade");
  }

  const { error } = await db.from(s.trades).upsert(tradeToDb({ trade, proposal: body.proposal, originKey: body.originKey }));
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Completed: each bottle goes to its new owner, off the market until they list it.
  if (trade.state === "completed" && !wasCompleted) {
    for (const [item, to] of [[a, trade.partyB], [b, trade.partyA]] as const) {
      const { error: moveErr } = await db
        .from(s.inventory)
        .update({ user_id: toDbId(to), trade_status: "not_available", user_rating: null, user_valuation: null })
        .eq(s.id, item);
      if (moveErr) return NextResponse.json({ error: `Trade saved, but moving the bottles failed: ${moveErr.message}` }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true, trade });
}
