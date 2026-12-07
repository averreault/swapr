import { describe, expect, it } from "vitest";
import { MAX_TRADE_CASH, newTrade, replayTrade, transition, TradeTransitionError, type Trade, type TradeEvent } from "../src";

const start = () => newTrade("t-1~2", { userId: "a", itemId: "1" }, { userId: "b", itemId: "2" });
const run = (t: Trade, ...events: TradeEvent[]) => events.reduce(transition, t);

describe("trade lifecycle", () => {
  it("only the other party can accept", () => {
    const t = run(start(), { type: "OFFER", by: "a", cash: 10 });
    expect(() => transition(t, { type: "ACCEPT", by: "a" })).toThrow(TradeTransitionError);
    expect(transition(t, { type: "ACCEPT", by: "b" }).state).toBe("agreed");
  });

  it("refuses cash that isn't a sane number", () => {
    for (const cash of [NaN, Infinity, -Infinity, MAX_TRADE_CASH + 1, -MAX_TRADE_CASH - 1])
      expect(() => transition(start(), { type: "OFFER", by: "a", cash })).toThrow(TradeTransitionError);
    expect(transition(start(), { type: "OFFER", by: "a", cash: -MAX_TRADE_CASH }).offer?.cash).toBe(-MAX_TRADE_CASH);
  });

  it("after renegotiating a dispute, goes straight back to inspection (items are at the hub)", () => {
    let t = run(
      start(),
      { type: "OFFER", by: "a", cash: 0 },
      { type: "ACCEPT", by: "b" },
      { type: "LABELS_CREATED" },
      { type: "RECEIVED", userId: "a" },
      { type: "RECEIVED", userId: "b" },
      { type: "INSPECTED", userId: "a", passed: false },
    );
    expect(t.state).toBe("disputed");
    t = run(t, { type: "RESOLVE_DISPUTE", outcome: "renegotiate" }, { type: "OFFER", by: "a", cash: 20 }, { type: "ACCEPT", by: "b" }, { type: "LABELS_CREATED" });
    expect(t.state).toBe("inspecting");
    expect(t.inspection).toEqual({});
  });

  it("swaps items only before any offer, between the same two people", () => {
    const swap: TradeEvent = { type: "REPLACE_ITEMS", partyA: "b", partyB: "a", itemA: "3", itemB: "1" };
    expect(transition(start(), swap)).toMatchObject({ partyA: "b", partyB: "a", itemA: "3", itemB: "1" });
    expect(() => transition(start(), { ...swap, partyB: "c" })).toThrow(TradeTransitionError);
    expect(() => transition(run(start(), { type: "OFFER", by: "a", cash: 0 }), swap)).toThrow(TradeTransitionError);
  });
});

describe("replayTrade", () => {
  it("re-applies new steps and returns the server's own result", () => {
    const stored = run(start(), { type: "OFFER", by: "a", cash: 10 });
    const next = transition(stored, { type: "ACCEPT", by: "b" });
    expect(replayTrade(stored, { ...next, state: "completed" }).state).toBe("agreed");
  });

  it("rejects a client that is out of date", () => {
    const stored = run(start(), { type: "OFFER", by: "a", cash: 10 }, { type: "ACCEPT", by: "b" });
    const stale = run(start(), { type: "OFFER", by: "a", cash: 10 }, { type: "OFFER", by: "a", cash: 50 });
    expect(() => replayTrade(stored, stale)).toThrow(/moved on/);
  });

  it("rejects steps without their event or that don't add up", () => {
    const stored = start();
    const forged: Trade = { ...stored, state: "completed", history: [{ state: "completed", event: "DELIVERED" }] };
    expect(() => replayTrade(stored, forged)).toThrow(TradeTransitionError);
    const lying: Trade = { ...stored, history: [{ state: "agreed", event: "OFFER", e: { type: "OFFER", by: "a", cash: 1 } }] };
    expect(() => replayTrade(stored, lying)).toThrow(TradeTransitionError);
  });
});
