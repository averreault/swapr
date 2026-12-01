/**
 * Converts between Supabase rows (integer ids, snake_case) and the app's
 * shapes. Used only by the API routes. Column names come from the category's
 * DbSchema (collection.fragrance_id / cellar.wine_id...).
 */
import type { InventoryRow } from "@/categories/types";
import type { DbSchema } from "./db-schema";
import type { StoredSwipe, StoredTrade } from "./persistence";
import { fromDbId, toDbId } from "./supabase-server";

/** An inventory row as stored: integer ids, the category's own columns. */
export type DbBottle = Record<string, number | string | null>;

const optNum = (v: unknown) => (v == null ? null : Number(v));

export function bottleFromDb(s: DbSchema, r: DbBottle): InventoryRow {
  return {
    [s.id]: fromDbId(r[s.id] as number),
    user_id: fromDbId(r.user_id as number),
    [s.item]: fromDbId(r[s.item] as number),
    [s.size]: Number(r[s.size]),
    [s.fill]: Number(r[s.fill]),
    user_valuation: optNum(r.user_valuation),
    trade_status: r.trade_status,
    user_rating: optNum(r.user_rating),
  } as unknown as InventoryRow;
}

const STATUSES = new Set(["want", "open", "not_available"]);

/** Validates an inventory row sent by the browser. Throws on bad input. */
export function bottleToDb(s: DbSchema, input: Partial<InventoryRow>): DbBottle {
  const r = input as Record<string, unknown>;
  const size = Number(r[s.size]);
  const fill = Number(r[s.fill]);
  const rating = r.user_rating == null ? null : Number(r.user_rating);
  const price = r.user_valuation == null ? null : Number(r.user_valuation);
  if (!r.user_id || !r[s.item]) throw new Error(`user_id and ${s.item} are required`);
  if (!Number.isFinite(size) || size <= 0 || size > s.sizeMax || (s.integerSize && !Number.isInteger(size)))
    throw new Error(`${s.size} must be 1-${s.sizeMax}`);
  if (!Number.isFinite(fill) || fill < 0 || fill > 100) throw new Error(`${s.fill} must be 0-100`);
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) throw new Error("user_rating must be 1-5");
  if (price !== null && !(Number.isFinite(price) && price >= 0)) throw new Error("user_valuation must be >= 0");
  if (!STATUSES.has(String(r.trade_status))) throw new Error("trade_status must be want, open or not_available");
  return {
    ...(r[s.id] ? { [s.id]: toDbId(String(r[s.id])) } : {}),
    user_id: toDbId(String(r.user_id)),
    [s.item]: toDbId(String(r[s.item])),
    [s.size]: Math.round(size),
    [s.fill]: Math.round(fill),
    user_valuation: price,
    trade_status: String(r.trade_status),
    user_rating: rating,
  };
}

export interface DbSwipe {
  user_id: number;
  proposal_key: string;
  decision: "yes" | "no";
  decided_at: string;
  mode: string | null;
  compatibility: number | null;
  mutual_score: number | null;
  simulated: boolean;
  proposal: StoredSwipe["proposal"] | null;
}

export const swipeFromDb = (r: DbSwipe): StoredSwipe => ({
  userId: fromDbId(r.user_id),
  proposalKey: r.proposal_key,
  decision: r.decision,
  at: r.decided_at,
  mode: (r.mode ?? undefined) as StoredSwipe["mode"],
  compatibility: r.compatibility == null ? undefined : Number(r.compatibility),
  mutualScore: r.mutual_score == null ? undefined : Number(r.mutual_score),
  simulated: r.simulated,
  proposal: r.proposal ?? undefined,
});

export function swipeToDb(s: StoredSwipe): DbSwipe {
  if (s.decision !== "yes" && s.decision !== "no") throw new Error("decision must be yes or no");
  if (!s.proposalKey) throw new Error("proposalKey is required");
  return {
    user_id: toDbId(s.userId),
    proposal_key: s.proposalKey,
    decision: s.decision,
    decided_at: s.at ?? new Date().toISOString(),
    mode: s.mode ?? null,
    compatibility: s.compatibility ?? null,
    mutual_score: s.mutualScore ?? null,
    simulated: !!s.simulated,
    proposal: s.proposal ?? null,
  };
}

export interface DbTrade {
  trade_id: string;
  party_a: number;
  party_b: number;
  bottle_a: number | null;
  bottle_b: number | null;
  proposal_key: string;
  state: string;
  cash_a_to_b: number;
  mode: string | null;
  data: StoredTrade["trade"];
  proposal: StoredTrade["proposal"];
  updated_at: string;
}

export const tradeFromDb = (r: DbTrade): StoredTrade => ({ trade: r.data, proposal: r.proposal });

export function tradeToDb({ trade, proposal }: StoredTrade): DbTrade {
  if (!trade?.id || !proposal?.key) throw new Error("trade and proposal are required");
  return {
    trade_id: trade.id,
    party_a: toDbId(trade.partyA),
    party_b: toDbId(trade.partyB),
    bottle_a: toDbId(trade.itemA),
    bottle_b: toDbId(trade.itemB),
    proposal_key: proposal.key,
    state: trade.state,
    cash_a_to_b: trade.offer?.cash ?? 0,
    mode: proposal.mode ?? null,
    data: trade,
    proposal,
    updated_at: new Date().toISOString(),
  };
}
