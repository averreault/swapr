"use client";

import {
  newTrade,
  successFunnel,
  transition,
  type OwnedItem,
  type RecommendationMode,
  type SuccessFunnel,
  type TradeEvent,
  type TradeProposal,
} from "@qzips/core";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { itemToRow, rowToItem, type InventoryRow } from "./category";
import { COUNTERPART_YES_THRESHOLD, proposalFor, seedInventory, seedRows, setInventory, userName } from "./engine";
import { connect, type Backend, type StoredSwipe, type StoredTrade } from "./persistence";

export type MatchRecord = StoredTrade;

/** What was liked: just their bottle (open to any of mine), or this exact pairing. */
export type LikeKind = "bottle" | "trade";
/** Proposal snapshot plus what kind of like started it (saved in the JSON). */
export type LikedProposal = TradeProposal & { likeKind?: LikeKind };
export const likeKindOf = (p: TradeProposal) => (p as LikedProposal).likeKind ?? "trade";

/** Fields a person can set on a bottle. */
export type BottleInput = Pick<OwnedItem, "catalogId" | "size" | "fill" | "availability"> &
  Partial<Pick<OwnedItem, "rating" | "ownerPrice">>;

interface Store {
  viewerId: string;
  setViewerId(id: string): void;
  mode: RecommendationMode;
  setMode(m: RecommendationMode): void;
  offerIds: string[];
  toggleOffer(id: string): void;
  setOffer(ids: string[]): void;
  clearOffer(): void;
  swiped: Set<string>;
  /** Proposals the viewer liked that the other person hasn't accepted yet. */
  sentLikes: LikedProposal[];
  /** Discover: like (bottle or trade) or pass. A like waits for the other person. */
  swipe(p: TradeProposal, decision: "yes" | "no", kind?: LikeKind): "pending" | "passed";
  /** Likes: accept someone's like. Starts the negotiation in Trades. */
  acceptLike(p: TradeProposal): void;
  /** Demo: have the other collector answer a pending like now. */
  simulateReply(p: TradeProposal): "accepted" | "declined";
  /** Trades: offer a different bottle of mine (before any offer is made). */
  changeMyBottle(tradeId: string, myItemId: string): string | null;
  /** One-line message for the toast (likes accepted, etc). */
  notice: string | null;
  setNotice(m: string | null): void;
  undo(): void;
  canUndo: boolean;
  matches: MatchRecord[];
  advance(tradeId: string, event: TradeEvent): string | null;

  /** Bumps whenever the inventory changes; add it to useMemo deps that read the engine. */
  inventoryVersion: number;
  addBottle(input: BottleInput): Promise<void>;
  updateBottle(id: string, patch: Partial<BottleInput>): void;
  removeBottle(id: string): void;

  /** Trade Success Probability funnel, across everyone and per mode. */
  funnel: SuccessFunnel;
  funnelByMode: Record<RecommendationMode, SuccessFunnel>;

  /** Where data is saved, once known. */
  storage: Backend["kind"] | "loading";
  saveError: string | null;
  resetLocal?: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

function groupRows(rows: readonly InventoryRow[]) {
  const map = new Map<string, OwnedItem[]>();
  for (const row of rows) {
    const item = rowToItem(row);
    map.set(item.ownerId, [...(map.get(item.ownerId) ?? []), item]);
  }
  return map;
}

const PREFS_KEY = "swapr:prefs";

export function StoreProvider({ children }: { children: ReactNode }) {
  const [viewerId, setViewerIdRaw] = useState("1");
  const [mode, setMode] = useState<RecommendationMode>("balanced");
  const [offerIds, setOfferIds] = useState<string[]>([]);
  const [inventory, setInventoryState] = useState<ReadonlyMap<string, readonly OwnedItem[]>>(seedInventory);
  const [inventoryVersion, setInventoryVersion] = useState(0);
  const [swipes, setSwipes] = useState<StoredSwipe[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [backend, setBackend] = useState<Backend | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // The engine reads the inventory from module state; keep it in sync before
  // any child renders.
  setInventory(inventory);

  const matchesRef = useRef(matches);
  matchesRef.current = matches;
  const swipesRef = useRef(swipes);
  swipesRef.current = swipes;

  // Load saved data once (Supabase if configured, else this browser).
  useEffect(() => {
    let cancelled = false;
    try {
      const prefs = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}") as { viewerId?: string; mode?: RecommendationMode };
      if (prefs.viewerId) setViewerIdRaw(prefs.viewerId);
      if (prefs.mode) setMode(prefs.mode);
    } catch {
      // ignore
    }
    connect(seedRows).then(({ backend, state }) => {
      if (cancelled) return;
      setBackend(backend);
      if (state.inventory && state.inventory.length) {
        setInventoryState(groupRows(state.inventory));
        setInventoryVersion((v) => v + 1);
      }
      setSwipes(state.swipes);
      setMatches(state.trades);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ viewerId, mode }));
    } catch {
      // ignore
    }
  }, [viewerId, mode]);

  const persist = useCallback(
    (f: (b: Backend) => Promise<unknown>) => {
      if (!backend) return;
      f(backend).then(
        () => setSaveError(null),
        (e: Error) => setSaveError(e.message),
      );
    },
    [backend],
  );

  const setViewerId = useCallback((id: string) => {
    setViewerIdRaw(id);
    setOfferIds([]);
  }, []);

  const mySwipes = useMemo(() => swipes.filter((s) => s.userId === viewerId && !s.simulated), [swipes, viewerId]);
  const swiped = useMemo(() => new Set(mySwipes.map((s) => s.proposalKey)), [mySwipes]);
  const matchedKeys = useMemo(() => new Set(matches.map((m) => m.proposal.key)), [matches]);
  const sentLikes = useMemo(
    () =>
      mySwipes
        .filter((s) => s.decision === "yes" && s.proposal && !matchedKeys.has(s.proposalKey))
        // Not answered with a "no" by the other person yet.
        .filter((s) => !swipes.some((x) => x.userId !== viewerId && x.proposalKey === s.proposalKey && x.decision === "no"))
        .map((s) => s.proposal! as LikedProposal)
        .reverse(),
    [mySwipes, matchedKeys, swipes, viewerId],
  );

  const [notice, setNoticeRaw] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setNotice = useCallback((m: string | null) => {
    setNoticeRaw(m);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    if (m) noticeTimer.current = setTimeout(() => setNoticeRaw(null), 3600);
  }, []);

  const record = useCallback(
    (added: StoredSwipe[]) => {
      setSwipes((s) => [
        ...s.filter((x) => !added.some((a) => a.userId === x.userId && a.proposalKey === x.proposalKey)),
        ...added,
      ]);
      persist(async (b) => {
        for (const a of added) await b.saveSwipe(a);
      });
    },
    [persist],
  );

  /** Both sides said yes: open the trade (negotiation starts in Trades). */
  const openTrade = useCallback(
    (p: TradeProposal, a: string, b: string) => {
      const trade = newTrade(`t-${p.key}`, { userId: a, itemId: p.me.gives.item.id }, { userId: b, itemId: p.them.gives.item.id });
      if (matchesRef.current.some((m) => m.trade.id === trade.id && m.trade.state !== "cancelled")) return;
      const rec = { trade, proposal: p };
      setMatches((m) => [rec, ...m.filter((x) => x.trade.id !== trade.id)]);
      persist((bk) => bk.saveTrade(rec));
    },
    [persist],
  );

  const swipeRecord = (userId: string, p: TradeProposal, decision: "yes" | "no", compat: number, extra: Partial<StoredSwipe> = {}): StoredSwipe => ({
    userId,
    proposalKey: p.key,
    decision,
    at: new Date().toISOString(),
    mode: p.mode,
    compatibility: compat,
    mutualScore: p.mutualScore,
    ...extra,
  });

  const theyWouldAccept = (p: TradeProposal) => p.them.compatibility.score >= COUNTERPART_YES_THRESHOLD;

  const simulateReply: Store["simulateReply"] = useCallback(
    (p) => {
      const name = p.them.userId;
      if (theyWouldAccept(p)) {
        record([swipeRecord(name, p, "yes", p.them.compatibility.score, { simulated: true })]);
        openTrade(p, viewerId, name);
        return "accepted";
      }
      record([swipeRecord(name, p, "no", p.them.compatibility.score, { simulated: true })]);
      return "declined";
    },
    [record, openTrade, viewerId],
  );

  const swipe: Store["swipe"] = useCallback(
    (p, decision, kind = "trade") => {
      const liked: LikedProposal = { ...p, likeKind: kind };
      record([swipeRecord(viewerId, p, decision, p.me.compatibility.score, { proposal: decision === "yes" ? liked : undefined })]);
      if (decision === "no") return "passed";
      // Demo counterpart: if this trade works for them, they accept the like
      // a moment later and the negotiation opens in Trades.
      if (theyWouldAccept(p)) {
        const who = p.them.userId;
        setTimeout(() => {
          const stillLiked = swipesRef.current.some((s) => s.userId === viewerId && s.proposalKey === p.key && s.decision === "yes");
          if (!stillLiked) return;
          record([swipeRecord(who, p, "yes", p.them.compatibility.score, { simulated: true })]);
          openTrade(liked, viewerId, who);
          setNotice(`${userName(who)} accepted your like for ${p.them.gives.entry.name}. Negotiate in Trades.`);
        }, 2500);
      }
      return "pending";
    },
    [viewerId, record, openTrade, setNotice],
  );

  const acceptLike: Store["acceptLike"] = useCallback(
    (p) => {
      // They liked first (simulated), you accept: both said yes.
      record([
        swipeRecord(p.them.userId, p, "yes", p.them.compatibility.score, { simulated: true }),
        swipeRecord(viewerId, p, "yes", p.me.compatibility.score, { proposal: p }),
      ]);
      openTrade(p, viewerId, p.them.userId);
    },
    [record, openTrade, viewerId],
  );

  const changeMyBottle: Store["changeMyBottle"] = useCallback(
    (tradeId, myItemId) => {
      const m = matchesRef.current.find((x) => x.trade.id === tradeId);
      if (!m) return "Trade not found";
      if (m.trade.state !== "matched") return "You can only change bottles before an offer is made";
      const meIsA = m.trade.partyA === viewerId;
      const theirItemId = meIsA ? m.trade.itemB : m.trade.itemA;
      const p = proposalFor(viewerId, myItemId, theirItemId, m.proposal.mode ?? "balanced");
      if (!p) return "That bottle can't be traded for theirs (they may already own it)";
      // Keep the trade's identity; store the proposal from the viewer's side as party A.
      const next: MatchRecord = {
        proposal: { ...p, likeKind: likeKindOf(m.proposal) } as LikedProposal,
        trade: { ...m.trade, partyA: viewerId, partyB: p.them.userId, itemA: myItemId, itemB: theirItemId },
      };
      setMatches((ms) => ms.map((x) => (x.trade.id === tradeId ? next : x)));
      persist((b) => b.saveTrade(next));
      return null;
    },
    [viewerId, persist],
  );

  const undo = useCallback(() => {
    const last = [...swipesRef.current].reverse().find((s) => s.userId === viewerId && !s.simulated);
    if (!last) return;
    setSwipes((s) => s.filter((x) => x !== last));
    persist((b) => b.deleteSwipe(last.userId, last.proposalKey));
    // Undoing a "yes" that matched also cancels the trade, if nobody has acted on it yet.
    const m = matchesRef.current.find((x) => x.proposal.key === last.proposalKey && x.trade.state === "matched");
    if (m) {
      const cancelled = { ...m, trade: transition(m.trade, { type: "CANCEL" }) };
      setMatches((ms) => ms.map((x) => (x.trade.id === m.trade.id ? cancelled : x)));
      persist((b) => b.saveTrade(cancelled));
    }
  }, [viewerId, persist]);

  const advance: Store["advance"] = useCallback(
    (tradeId, event) => {
      const m = matchesRef.current.find((x) => x.trade.id === tradeId);
      if (!m) return "Trade not found";
      let next;
      try {
        next = { ...m, trade: transition(m.trade, event) };
      } catch (e) {
        return (e as Error).message;
      }
      setMatches((ms) => ms.map((x) => (x.trade.id === tradeId ? next : x)));
      persist((b) => b.saveTrade(next));
      return null;
    },
    [persist],
  );

  // ---- Inventory edits --------------------------------------------------

  const replaceInventory = useCallback((f: (inv: ReadonlyMap<string, readonly OwnedItem[]>) => Map<string, readonly OwnedItem[]>) => {
    setInventoryState((inv) => f(inv));
    setInventoryVersion((v) => v + 1);
  }, []);

  const addBottle: Store["addBottle"] = useCallback(
    async (input) => {
      if (!backend) throw new Error("Still loading, try again in a moment");
      const draft: OwnedItem = { id: "", ownerId: viewerId, ...input };
      const { bottle_id: _ignored, ...row } = itemToRow(draft);
      const saved = await backend.saveBottle(row);
      const item = rowToItem(saved);
      replaceInventory((inv) => {
        const next = new Map(inv);
        next.set(item.ownerId, [...(inv.get(item.ownerId) ?? []), item]);
        return next;
      });
    },
    [backend, viewerId, replaceInventory],
  );

  const updateBottle: Store["updateBottle"] = useCallback(
    (id, patch) => {
      const current = inventory.get(viewerId)?.find((i) => i.id === id);
      if (!current) return;
      const updated: OwnedItem = { ...current, ...patch };
      replaceInventory((inv) => {
        const next = new Map(inv);
        next.set(viewerId, (inv.get(viewerId) ?? []).map((i) => (i.id === id ? updated : i)));
        return next;
      });
      persist((b) => b.saveBottle(itemToRow(updated)));
      // A bottle taken off the market can't be offered any more.
      if (updated.availability === "keep") setOfferIds((o) => o.filter((x) => x !== id));
    },
    [inventory, viewerId, persist, replaceInventory],
  );

  const removeBottle: Store["removeBottle"] = useCallback(
    (id) => {
      replaceInventory((inv) => {
        const next = new Map(inv);
        next.set(viewerId, (inv.get(viewerId) ?? []).filter((i) => i.id !== id));
        return next;
      });
      setOfferIds((o) => o.filter((x) => x !== id));
      persist((b) => b.deleteBottle(id));
    },
    [viewerId, persist, replaceInventory],
  );

  // ---- Metrics -----------------------------------------------------------

  const { funnel, funnelByMode } = useMemo(() => {
    const trades = matches.map((m) => ({ proposalKey: m.proposal.key, state: m.trade.state, history: m.trade.history }));
    // Per mode: proposals decided while in that mode, and the trades they led to.
    const byMode = (md: RecommendationMode) => successFunnel(swipes.filter((s) => s.mode === md), trades);
    return {
      funnel: successFunnel(swipes, trades),
      funnelByMode: { familiar: byMode("familiar"), balanced: byMode("balanced"), discovery: byMode("discovery") },
    };
  }, [swipes, matches]);

  const value: Store = {
    viewerId,
    setViewerId,
    mode,
    setMode,
    offerIds,
    toggleOffer: (id) => setOfferIds((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])),
    setOffer: setOfferIds,
    clearOffer: () => setOfferIds([]),
    swiped,
    sentLikes,
    swipe,
    acceptLike,
    simulateReply,
    changeMyBottle,
    notice,
    setNotice,
    undo,
    canUndo: mySwipes.length > 0,
    matches,
    advance,
    inventoryVersion,
    addBottle,
    updateBottle,
    removeBottle,
    funnel,
    funnelByMode,
    storage: backend?.kind ?? "loading",
    saveError,
    resetLocal: backend?.reset
      ? async () => {
          await backend.reset!();
          window.location.reload();
        }
      : undefined,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}
