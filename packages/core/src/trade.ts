/**
 * Trade lifecycle (modules 5-9) as a pure state machine. Decisions from the
 * business-logic diagram are explicit yes/no branches:
 *   negotiate? yes -> exchange, no -> no-deal (offer sell listing)
 *   verify?    yes -> settle,   no -> dispute
 * No item ships to its new owner until BOTH inspections pass.
 */

export type TradeState =
  | "matched"
  | "negotiating"
  | "agreed"
  | "awaiting-inbound"
  | "inspecting"
  | "settling"
  | "completed"
  | "disputed"
  | "no-deal"
  | "cancelled";

export type TradeEvent =
  | { type: "OPEN_CHAT" }
  | { type: "OFFER"; by: string; cash: number }
  | { type: "ACCEPT"; by: string }
  | { type: "DECLINE"; by: string }
  | { type: "LABELS_CREATED" }
  | { type: "RECEIVED"; userId: string }
  | { type: "INSPECTED"; userId: string; passed: boolean }
  | { type: "FUNDS_CLEARED" }
  | { type: "DELIVERED" }
  | { type: "RESOLVE_DISPUTE"; outcome: "renegotiate" | "return" }
  | { type: "CANCEL"; by?: string }
  /** Before any offer: one party swaps which of their items they give. */
  | { type: "REPLACE_ITEMS"; partyA: string; partyB: string; itemA: string; itemB: string };

/** Largest cash amount either way in one trade. */
export const MAX_TRADE_CASH = 100_000;

/** Trades that are over: nothing more can happen to them. */
export const CLOSED_STATES: readonly TradeState[] = ["completed", "no-deal", "cancelled"];
/** Trades where both sides committed their items: those items can't be traded elsewhere. */
export const COMMITTED_STATES: readonly TradeState[] = ["agreed", "awaiting-inbound", "inspecting", "settling", "disputed"];
export const isClosed = (s: TradeState) => CLOSED_STATES.includes(s);
export const isCommitted = (s: TradeState) => COMMITTED_STATES.includes(s);

export interface Offer {
  by: string;
  /** Cash from party A to party B (negative = B pays A). */
  cash: number;
}

export interface Trade {
  id: string;
  partyA: string;
  partyB: string;
  itemA: string;
  itemB: string;
  state: TradeState;
  offer?: Offer;
  received: Record<string, boolean>;
  inspection: Record<string, boolean | undefined>;
  /** Every event applied, with the state it led to. `e` (the full event) lets a server replay it. */
  history: { state: TradeState; event: TradeEvent["type"]; e?: TradeEvent }[];
}

export function newTrade(
  id: string,
  a: { userId: string; itemId: string },
  b: { userId: string; itemId: string },
): Trade {
  return {
    id,
    partyA: a.userId,
    partyB: b.userId,
    itemA: a.itemId,
    itemB: b.itemId,
    state: "matched",
    received: {},
    inspection: {},
    history: [],
  };
}

export class TradeTransitionError extends Error {}

export function transition(trade: Trade, event: TradeEvent): Trade {
  const t: Trade = {
    ...trade,
    received: { ...trade.received },
    inspection: { ...trade.inspection },
  };
  const bad = () => {
    throw new TradeTransitionError(`${event.type} not allowed in state ${trade.state}`);
  };
  const isParty = (u: string) => u === t.partyA || u === t.partyB;

  switch (event.type) {
    case "CANCEL":
      if (["matched", "negotiating", "agreed"].includes(t.state)) t.state = "cancelled";
      else bad();
      break;
    case "OPEN_CHAT":
      if (t.state === "matched") t.state = "negotiating";
      else bad();
      break;
    case "REPLACE_ITEMS": {
      const same = new Set([event.partyA, event.partyB]);
      if (t.state === "matched" && same.has(t.partyA) && same.has(t.partyB) && event.partyA !== event.partyB && event.itemA && event.itemB) {
        t.partyA = event.partyA;
        t.partyB = event.partyB;
        t.itemA = event.itemA;
        t.itemB = event.itemB;
      } else bad();
      break;
    }
    case "OFFER":
      if (!Number.isFinite(event.cash) || Math.abs(event.cash) > MAX_TRADE_CASH)
        throw new TradeTransitionError(`Cash must be a number up to ${MAX_TRADE_CASH.toLocaleString("en-US")}`);
      if ((t.state === "matched" || t.state === "negotiating") && isParty(event.by)) {
        t.offer = { by: event.by, cash: Math.round(event.cash * 100) / 100 };
        t.state = "negotiating";
      } else bad();
      break;
    case "ACCEPT":
      // Decision: negotiate succeeded? Only the *other* party can accept.
      if (t.state === "negotiating" && t.offer && isParty(event.by) && event.by !== t.offer.by)
        t.state = "agreed";
      else bad();
      break;
    case "DECLINE":
      if (t.state === "negotiating" && isParty(event.by)) t.state = "no-deal";
      else bad();
      break;
    case "LABELS_CREATED":
      // After a renegotiation both items are already at the hub: inspect them again.
      if (t.state === "agreed") t.state = t.received[t.partyA] && t.received[t.partyB] ? "inspecting" : "awaiting-inbound";
      else bad();
      break;
    case "RECEIVED":
      if (t.state === "awaiting-inbound" && isParty(event.userId)) {
        t.received[event.userId] = true;
        if (t.received[t.partyA] && t.received[t.partyB]) t.state = "inspecting";
      } else bad();
      break;
    case "INSPECTED":
      if (t.state === "inspecting" && isParty(event.userId)) {
        t.inspection[event.userId] = event.passed;
        // Decision: verify passed?
        if (event.passed === false) t.state = "disputed";
        else if (t.inspection[t.partyA] && t.inspection[t.partyB]) t.state = "settling";
      } else bad();
      break;
    case "FUNDS_CLEARED":
      if (t.state !== "settling") bad();
      break;
    case "DELIVERED":
      if (t.state === "settling") t.state = "completed";
      else bad();
      break;
    case "RESOLVE_DISPUTE":
      if (t.state !== "disputed") bad();
      t.state = event.outcome === "renegotiate" ? "negotiating" : "cancelled";
      if (event.outcome === "renegotiate") {
        t.inspection = {};
        t.offer = undefined;
      }
      break;
  }
  t.history = [...trade.history, { state: t.state, event: event.type, e: event }];
  return t;
}

/**
 * Check a trade a client sent against the stored one and recompute it: the
 * stored history must be a prefix of the new one, and every new step must
 * carry its event and be a legal transition. Returns the trade as the server
 * computes it (never trust the client's own state). Throws TradeTransitionError
 * when the client is out of date or the steps aren't legal.
 */
export function replayTrade(stored: Trade, next: Trade): Trade {
  if (next.id !== stored.id) throw new TradeTransitionError("Different trade");
  const old = stored.history;
  if (next.history.length < old.length) throw new TradeTransitionError("This trade has moved on since you loaded it");
  for (let i = 0; i < old.length; i++) {
    if (old[i]!.state !== next.history[i]!.state || old[i]!.event !== next.history[i]!.event)
      throw new TradeTransitionError("This trade has moved on since you loaded it");
  }
  let t = stored;
  for (const step of next.history.slice(old.length)) {
    if (!step.e || step.e.type !== step.event) throw new TradeTransitionError("Missing trade event");
    t = transition(t, step.e);
    if (t.state !== step.state) throw new TradeTransitionError("Trade step doesn't add up");
  }
  return t;
}
