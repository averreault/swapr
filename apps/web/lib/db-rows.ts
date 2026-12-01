/**
 * Converts between Supabase rows (integer ids, snake_case) and the app's
 * shapes. Used only by the API routes.
 */
import type { InventoryRow } from "./category";
import type { StoredSwipe, StoredTrade } from "./persistence";
import { fromDbId, toDbId } from "./supabase-server";

export interface DbBottle {
  bottle_id: number;
  user_id: number;
  fragrance_id: number;
  bottle_size: number;
  fill_level: number;
  user_valuation: number | null;
  trade_status: InventoryRow["trade_status"];
  user_rating: number | null;
}

export const bottleFromDb = (r: DbBottle): InventoryRow => ({
  bottle_id: fromDbId(r.bottle_id),
  user_id: fromDbId(r.user_id),
  fragrance_id: fromDbId(r.fragrance_id),
  bottle_size: Number(r.bottle_size),
  fill_level: Number(r.fill_level),
  user_valuation: r.user_valuation == null ? null : Number(r.user_valuation),
  trade_status: r.trade_status,
  user_rating: r.user_rating == null ? null : Number(r.user_rating),
});

const STATUSES = new Set(["want", "open", "not_available"]);

/** Validates a bottle sent by the browser. Throws on bad input. */
export function bottleToDb(r: Partial<InventoryRow>): Omit<DbBottle, "bottle_id"> & { bottle_id?: number } {
  const size = Number(r.bottle_size);
  const fill = Number(r.fill_level);
  const rating = r.user_rating == null ? null : Number(r.user_rating);
  const price = r.user_valuation == null ? null : Number(r.user_valuation);
  if (!r.user_id || !r.fragrance_id) throw new Error("user_id and fragrance_id are required");
  if (!Number.isFinite(size) || size <= 0 || size > 1000) throw new Error("bottle_size must be 1-1000 ml");
  if (!Number.isFinite(fill) || fill < 0 || fill > 100) throw new Error("fill_level must be 0-100");
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) throw new Error("user_rating must be 1-5");
  if (price !== null && !(Number.isFinite(price) && price >= 0)) throw new Error("user_valuation must be >= 0");
  if (!STATUSES.has(String(r.trade_status))) throw new Error("trade_status must be want, open or not_available");
  return {
    ...(r.bottle_id ? { bottle_id: toDbId(r.bottle_id) } : {}),
    user_id: toDbId(r.user_id),
    fragrance_id: toDbId(r.fragrance_id),
    bottle_size: Math.round(size),
    fill_level: Math.round(fill),
    user_valuation: price,
    trade_status: r.trade_status!,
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
