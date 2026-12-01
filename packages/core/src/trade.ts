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
  | { type: "CANCEL" };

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
  history: { state: TradeState; event: TradeEvent["type"] }[];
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
    case "OFFER":
      if ((t.state === "matched" || t.state === "negotiating") && isParty(event.by)) {
        t.offer = { by: event.by, cash: event.cash };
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
      if (t.state === "agreed") t.state = "awaiting-inbound";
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
  t.history = [...trade.history, { state: t.state, event: event.type }];
  return t;
}
