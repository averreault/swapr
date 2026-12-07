"use client";

import {
  isClosed,
  isCommitted,
  newTrade,
  RECOMMENDATION_MODES,
  successFunnel,
  transition,
  type OwnedItem,
  type RecommendationMode,
  type SuccessFunnel,
  type TradeEvent,
  type TradeProposal,
} from "@qzips/core";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { itemToRow, rowToItem, ui, type InventoryRow } from "./category";
import { proposalFor, seedInventory, seedRows, setInventory, setReserved } from "./engine";
import { LOCAL_KEYS } from "./local-keys";
import { forgetReviews } from "./reviews";
import { forgetCheck } from "./vision";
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
  /**
   * Discover: like (bottle or trade) or pass. A like waits for the other
   * person, unless they already liked the same pairing ("matched": the trade
   * opens). "blocked": nothing was saved (still loading, or not available).
   */
  swipe(p: TradeProposal, decision: "yes" | "no", kind?: LikeKind): "pending" | "passed" | "matched" | "blocked";
  /**
   * Likes inbox: real likes other collectors sent for the viewer's bottles,
   * from the viewer's side (me = the bottle they want from you).
   */
  incomingLikes: LikedProposal[];
  /** Answer a like in your inbox. Accept opens the negotiation in Trades. Returns an error, or null. */
  answerLike(p: TradeProposal, decision: "accept" | "pass"): string | null;
  /** Back out of a trade before anything ships (matched, negotiating or agreed). */
  cancelTrade(tradeId: string): string | null;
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
  /** Saves a new bottle and returns it (with its new id). */
  addBottle(input: BottleInput): Promise<OwnedItem>;
  /** Returns an error (e.g. the bottle is in a trade), or null. */
  updateBottle(id: string, patch: Partial<BottleInput>): string | null;
  removeBottle(id: string): string | null;
  /** The open trade a bottle is in, if any (its amount and identity are locked). */
  tradeOf(itemId: string): MatchRecord | undefined;
  /** False until saved data has loaded; actions wait for it. */
  ready: boolean;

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

const PREFS_KEY = LOCAL_KEYS.prefs;
const originOf = (m: MatchRecord) => m.originKey ?? m.proposal.key;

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
      if (typeof prefs.viewerId === "string" && prefs.viewerId) setViewerIdRaw(prefs.viewerId);
      if (prefs.mode && RECOMMENDATION_MODES.includes(prefs.mode)) setMode(prefs.mode);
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

  // Items in open trades. Committed ones (agreed and on) are out of matching
  // for everyone; any open trade locks a bottle's amount and identity.
  const openTradeByItem = useMemo(() => {
    const m = new Map<string, MatchRecord>();
    for (const r of matches) if (!isClosed(r.trade.state)) for (const id of [r.trade.itemA, r.trade.itemB]) if (!m.has(id) || isCommitted(r.trade.state)) m.set(id, r);
    return m;
  }, [matches]);
  const reserved = useMemo(
    () => new Set([...openTradeByItem].filter(([, r]) => isCommitted(r.trade.state)).map(([id]) => id)),
    [openTradeByItem],
  );
  setReserved(reserved);
  const reservedRef = useRef(reserved);
  reservedRef.current = reserved;
  const openTradeRef = useRef(openTradeByItem);
  openTradeRef.current = openTradeByItem;
  const inventoryRef = useRef(inventory);
  inventoryRef.current = inventory;
  const backendRef = useRef(backend);
  backendRef.current = backend;

  const mySwipes = useMemo(() => swipes.filter((s) => s.userId === viewerId && !s.simulated), [swipes, viewerId]);
  const swiped = useMemo(() => new Set(mySwipes.map((s) => s.proposalKey)), [mySwipes]);
  // Likes that turned into a trade (a cancelled one frees the like again, e.g. after undo).
  const matchedKeys = useMemo(() => new Set(matches.filter((m) => m.trade.state !== "cancelled").map(originOf)), [matches]);

  /** Does this user still own this item? */
  const owns = useCallback((userId: string, itemId: string) => !!inventoryRef.current.get(userId)?.some((i) => i.id === itemId), []);
  /** Both bottles of a proposal still exist with the same owners. */
  const stillThere = useCallback((p: TradeProposal) => owns(p.me.userId, p.me.gives.item.id) && owns(p.them.userId, p.them.gives.item.id), [owns]);

  const sentLikes = useMemo(
    () =>
      mySwipes
        .filter((s) => s.decision === "yes" && s.proposal && !matchedKeys.has(s.proposalKey))
        // Not answered with a "no" by the other person yet.
        .filter((s) => !swipes.some((x) => x.userId !== viewerId && x.proposalKey === s.proposalKey && x.decision === "no"))
        .filter((s) => stillThere(s.proposal!))
        .map((s) => s.proposal! as LikedProposal)
        .reverse(),
    // inventory: a removed bottle's likes disappear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mySwipes, matchedKeys, swipes, viewerId, stillThere, inventory],
  );

  // Real likes others sent for my bottles that I haven't answered yet.
  const incomingLikes = useMemo(() => {
    const answered = new Set(swipes.filter((s) => s.userId === viewerId).map((s) => s.proposalKey));
    return swipes
      .filter(
        (s) =>
          s.decision === "yes" &&
          !s.simulated &&
          s.userId !== viewerId &&
          s.proposal?.them.userId === viewerId &&
          s.proposal.me.userId === s.userId &&
          !answered.has(s.proposalKey) &&
          !matchedKeys.has(s.proposalKey) &&
          // Both bottles still there and not promised to another trade.
          stillThere(s.proposal) &&
          !reserved.has(s.proposal.me.gives.item.id) &&
          !reserved.has(s.proposal.them.gives.item.id),
      )
      .map((s) => {
        const p = s.proposal!;
        // Their like is stored from their side; mirror it so "me" is the viewer.
        return { ...p, me: p.them, them: p.me, suggestedCash: -p.suggestedCash } as LikedProposal;
      })
      .reverse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipes, viewerId, matchedKeys, reserved, stillThere, inventory]);

  const [notice, setNoticeRaw] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setNotice = useCallback((m: string | null) => {
    setNoticeRaw(m);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    if (m) noticeTimer.current = setTimeout(() => setNoticeRaw(null), 4500);
  }, []);
  const LOADING = "Still loading your saved data. Try again in a moment.";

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
    (p: TradeProposal, a: string, b: string): string | null => {
      const trade = newTrade(`t-${p.key}`, { userId: a, itemId: p.me.gives.item.id }, { userId: b, itemId: p.them.gives.item.id });
      if (matchesRef.current.some((m) => m.trade.id === trade.id && m.trade.state !== "cancelled")) return "You already have a trade for these two";
      const rec: MatchRecord = { trade, proposal: p, originKey: p.key };
      setMatches((m) => [rec, ...m.filter((x) => x.trade.id !== trade.id)]);
      persist((bk) => bk.saveTrade(rec));
      return null;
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

  /**
   * The same pairing worked out again from today's inventory (amounts may
   * have changed since a like), or null if it's no longer possible.
   */
  const fresh = useCallback((p: TradeProposal, viewer: string): TradeProposal | null => {
    if (!stillThere(p)) return null;
    if (reservedRef.current.has(p.me.gives.item.id) || reservedRef.current.has(p.them.gives.item.id)) return null;
    return proposalFor(viewer, p.me.gives.item.id, p.them.gives.item.id, p.mode ?? "balanced");
  }, [stillThere]);

  const swipe: Store["swipe"] = useCallback(
    (p, decision, kind = "trade") => {
      if (!backendRef.current) {
        setNotice(LOADING);
        return "blocked";
      }
      const liked: LikedProposal = { ...p, likeKind: kind };
      if (decision === "yes" && !fresh(p, viewerId)) {
        setNotice(`That ${ui.plugin.viz.itemNoun} isn't available any more.`);
        return "blocked";
      }
      record([swipeRecord(viewerId, p, decision, p.me.compatibility.score, { proposal: decision === "yes" ? liked : undefined })]);
      if (decision === "no") return "passed";
      // They already liked this exact pairing: a like both ways is a match.
      const theirs = swipesRef.current.find(
        (x) => x.userId === p.them.userId && x.proposalKey === p.key && x.decision === "yes" && !x.simulated && x.proposal?.them.userId === viewerId,
      );
      if (theirs && !openTrade(liked, viewerId, p.them.userId)) return "matched";
      // Otherwise the like goes to the other collector's inbox (Likes > Liked
      // you). Nothing happens until they accept it; nothing is auto-approved.
      return "pending";
    },
    [viewerId, record, openTrade, fresh, setNotice],
  );

  const answerLike: Store["answerLike"] = useCallback(
    (p, decision) => {
      if (!backendRef.current) return LOADING;
      if (decision === "pass") {
        record([swipeRecord(viewerId, p, "no", p.me.compatibility.score)]);
        return null;
      }
      // Rebuild it from today's inventory: the trade must show what's listed now.
      const now = fresh(p, viewerId);
      if (!now) return `This trade isn't possible any more: one of the ${ui.plugin.viz.itemNounPlural} was removed, changed hands or is promised in another trade.`;
      const accepted: LikedProposal = { ...now, likeKind: likeKindOf(p) };
      const err = openTrade(accepted, viewerId, p.them.userId);
      if (err) return err;
      record([swipeRecord(viewerId, accepted, "yes", accepted.me.compatibility.score, { proposal: accepted })]);
      return null;
    },
    [record, openTrade, viewerId, fresh],
  );

  const changeMyBottle: Store["changeMyBottle"] = useCallback(
    (tradeId, myItemId) => {
      if (!backendRef.current) return LOADING;
      const m = matchesRef.current.find((x) => x.trade.id === tradeId);
      if (!m) return "Trade not found";
      if (m.trade.state !== "matched") return "You can only change bottles before an offer is made";
      const meIsA = m.trade.partyA === viewerId;
      if (!meIsA && m.trade.partyB !== viewerId) return "This isn't your trade";
      const theirItemId = meIsA ? m.trade.itemB : m.trade.itemA;
      if (reservedRef.current.has(myItemId)) return `That ${ui.plugin.viz.itemNoun} is promised in another trade`;
      const p = proposalFor(viewerId, myItemId, theirItemId, m.proposal.mode ?? "balanced");
      if (!p) return `That ${ui.plugin.viz.itemNoun} can't be traded for theirs (they may already own it)`;
      let trade;
      try {
        // Keep the trade's identity; store the proposal from the viewer's side as party A.
        trade = transition(m.trade, { type: "REPLACE_ITEMS", partyA: viewerId, partyB: p.them.userId, itemA: myItemId, itemB: theirItemId });
      } catch (e) {
        return (e as Error).message;
      }
      const next: MatchRecord = { proposal: { ...p, likeKind: likeKindOf(m.proposal) } as LikedProposal, trade, originKey: originOf(m) };
      setMatches((ms) => ms.map((x) => (x.trade.id === tradeId ? next : x)));
      persist((b) => b.saveTrade(next));
      return null;
    },
    [viewerId, persist],
  );

  const undo = useCallback(() => {
    if (!backendRef.current) return setNotice(LOADING);
    const last = [...swipesRef.current].reverse().find((s) => s.userId === viewerId && !s.simulated);
    if (!last) return;
    // A "yes" that opened a trade can only be undone while nobody has acted on it.
    const m = matchesRef.current.find((x) => originOf(x) === last.proposalKey && x.trade.state !== "cancelled");
    if (m && m.trade.state !== "matched") {
      setNotice("That like already became a trade in progress. Cancel it in Trades instead.");
      return;
    }
    setSwipes((s) => s.filter((x) => x !== last));
    persist((b) => b.deleteSwipe(last.userId, last.proposalKey));
    if (m) {
      const cancelled = { ...m, trade: transition(m.trade, { type: "CANCEL", by: viewerId }) };
      setMatches((ms) => ms.map((x) => (x.trade.id === m.trade.id ? cancelled : x)));
      persist((b) => b.saveTrade(cancelled));
    }
  }, [viewerId, persist, setNotice]);

  // ---- Inventory edits --------------------------------------------------

  const replaceInventory = useCallback((f: (inv: ReadonlyMap<string, readonly OwnedItem[]>) => Map<string, readonly OwnedItem[]>) => {
    setInventoryState((inv) => f(inv));
    setInventoryVersion((v) => v + 1);
  }, []);

  /** A completed trade: each item goes to its new owner (off the market until they list it). */
  const handOver = useCallback(
    (t: MatchRecord["trade"]) => {
      const moves: [string, string, string][] = [
        [t.itemA, t.partyA, t.partyB],
        [t.itemB, t.partyB, t.partyA],
      ];
      // Work out the moves now (a state updater runs later, during render).
      const inv = inventoryRef.current;
      const moved: { item: OwnedItem; from: string }[] = [];
      for (const [itemId, from, to] of moves) {
        const item = (inv.get(from) ?? []).find((i) => i.id === itemId);
        if (item) moved.push({ from, item: { ...item, ownerId: to, availability: "keep", rating: undefined, ownerPrice: undefined } });
      }
      replaceInventory((cur) => {
        const next = new Map(cur);
        for (const { item, from } of moved) {
          next.set(from, (next.get(from) ?? []).filter((i) => i.id !== item.id));
          next.set(item.ownerId, [...(next.get(item.ownerId) ?? []).filter((i) => i.id !== item.id), item]);
        }
        return next;
      });
      // With Supabase the server moves them when it saves the completed trade.
      if (backendRef.current?.kind === "browser") persist(async (b) => { for (const { item } of moved) await b.saveBottle(itemToRow(item)); });
    },
    [replaceInventory, persist],
  );

  const advance: Store["advance"] = useCallback(
    (tradeId, event) => {
      if (!backendRef.current) return LOADING;
      const m = matchesRef.current.find((x) => x.trade.id === tradeId);
      if (!m) return "Trade not found";
      if (event.type === "ACCEPT") {
        // Each item can only be promised to one trade.
        const clash = matchesRef.current.find((x) => x.trade.id !== tradeId && isCommitted(x.trade.state) && [x.trade.itemA, x.trade.itemB].some((id) => id === m.trade.itemA || id === m.trade.itemB));
        if (clash) return `One of these ${ui.plugin.viz.itemNounPlural} is already promised in another trade`;
        if (!owns(m.trade.partyA, m.trade.itemA) || !owns(m.trade.partyB, m.trade.itemB)) return `One of these ${ui.plugin.viz.itemNounPlural} is no longer listed`;
      }
      let next: MatchRecord;
      try {
        next = { ...m, trade: transition(m.trade, event) };
      } catch (e) {
        return (e as Error).message;
      }
      setMatches((ms) => ms.map((x) => (x.trade.id === tradeId ? next : x)));
      persist((b) => b.saveTrade(next));
      if (next.trade.state === "completed" && m.trade.state !== "completed") handOver(next.trade);
      return null;
    },
    [persist, owns, handOver],
  );

  const cancelTrade: Store["cancelTrade"] = useCallback(
    (tradeId) => {
      const m = matchesRef.current.find((x) => x.trade.id === tradeId);
      if (!m) return "Trade not found";
      const err = advance(tradeId, { type: "CANCEL", by: viewerId });
      if (err) return err;
      // Record a "no" so the like that opened it doesn't come back as pending.
      const p = m.proposal;
      record([{ userId: viewerId, proposalKey: originOf(m), decision: "no", at: new Date().toISOString(), mode: p.mode }]);
      return null;
    },
    [advance, record, viewerId],
  );

  const tradeOf = useCallback((itemId: string) => openTradeRef.current.get(itemId), []);
  const AMOUNT_KEYS: (keyof BottleInput)[] = ["catalogId", "size", "fill"];

  const addBottle: Store["addBottle"] = useCallback(
    async (input) => {
      if (!backend) throw new Error(LOADING);
      const draft: OwnedItem = { id: "", ownerId: viewerId, ...input };
      // An empty id asks the backend for a new one.
      const saved = await backend.saveBottle(itemToRow(draft));
      const item = rowToItem(saved);
      replaceInventory((inv) => {
        const next = new Map(inv);
        next.set(item.ownerId, [...(inv.get(item.ownerId) ?? []), item]);
        return next;
      });
      return item;
    },
    [backend, viewerId, replaceInventory],
  );

  const updateBottle: Store["updateBottle"] = useCallback(
    (id, patch) => {
      if (!backendRef.current) return LOADING;
      const current = inventoryRef.current.get(viewerId)?.find((i) => i.id === id);
      if (!current) return "Bottle not found";
      const t = openTradeRef.current.get(id);
      if (t && AMOUNT_KEYS.some((k) => k in patch && patch[k] !== current[k]))
        return `This ${ui.plugin.viz.itemNoun} is in a trade, so its details are locked until the trade ends.`;
      if (t && isCommitted(t.trade.state) && patch.availability === "keep") return `This ${ui.plugin.viz.itemNoun} is promised in a trade.`;
      const updated: OwnedItem = { ...current, ...patch };
      replaceInventory((inv) => {
        const next = new Map(inv);
        next.set(viewerId, (inv.get(viewerId) ?? []).map((i) => (i.id === id ? updated : i)));
        return next;
      });
      persist((b) => b.saveBottle(itemToRow(updated)));
      // A bottle taken off the market can't be offered any more.
      if (updated.availability === "keep") setOfferIds((o) => o.filter((x) => x !== id));
      return null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewerId, persist, replaceInventory],
  );

  const removeBottle: Store["removeBottle"] = useCallback(
    (id) => {
      if (!backendRef.current) return LOADING;
      if (openTradeRef.current.get(id)) return `This ${ui.plugin.viz.itemNoun} is in a trade. Cancel or finish the trade first.`;
      replaceInventory((inv) => {
        const next = new Map(inv);
        next.set(viewerId, (inv.get(viewerId) ?? []).filter((i) => i.id !== id));
        return next;
      });
      setOfferIds((o) => o.filter((x) => x !== id));
      persist((b) => b.deleteBottle(id));
      forgetCheck(id);
      forgetReviews(id);
      return null;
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
    incomingLikes,
    answerLike,
    cancelTrade,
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
    tradeOf,
    ready: !!backend,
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
