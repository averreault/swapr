"use client";

import {
  InMemorySwipeRepository,
  type RecommendationMode,
  isMutualMatch,
  newTrade,
  transition,
  type Trade,
  type TradeEvent,
  type TradeProposal,
} from "@qzips/core";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export interface MatchRecord {
  trade: Trade;
  proposal: TradeProposal;
}

interface Store {
  viewerId: string;
  setViewerId(id: string): void;
  mode: RecommendationMode;
  setMode(m: RecommendationMode): void;
  offerIds: string[];
  toggleOffer(id: string): void;
  clearOffer(): void;
  swiped: Set<string>;
  swipe(p: TradeProposal, decision: "yes" | "no"): "match" | "pending" | "passed";
  undo(): void;
  matches: MatchRecord[];
  advance(tradeId: string, event: TradeEvent): string | null;
}

const Ctx = createContext<Store | null>(null);

/**
 * The counterpart is simulated in the demo: they say yes when the bottle
 * they'd receive scores well for them. In production their swipe arrives
 * asynchronously from their own feed.
 */
const COUNTERPART_YES_THRESHOLD = 0.4;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [viewerId, setViewerIdRaw] = useState("u-avery");
  const [mode, setMode] = useState<RecommendationMode>("balanced");
  const [offerIds, setOfferIds] = useState<string[]>([]);
  const [swipedByUser, setSwipedByUser] = useState<Record<string, string[]>>({});
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const repo = useRef(new InMemorySwipeRepository());

  const setViewerId = useCallback((id: string) => {
    setViewerIdRaw(id);
    setOfferIds([]);
  }, []);

  const swiped = useMemo(() => new Set(swipedByUser[viewerId] ?? []), [swipedByUser, viewerId]);

  const swipe: Store["swipe"] = useCallback(
    (p, decision) => {
      const at = new Date().toISOString();
      repo.current.record({ userId: viewerId, proposalKey: p.key, decision, at });
      setSwipedByUser((s) => ({ ...s, [viewerId]: [...(s[viewerId] ?? []), p.key] }));
      if (decision === "no") return "passed";

      const theyLikeIt = p.them.receivesScores.recommendation >= COUNTERPART_YES_THRESHOLD;
      if (theyLikeIt) repo.current.record({ userId: p.them.userId, proposalKey: p.key, decision: "yes", at });
      if (isMutualMatch(repo.current, p.key, viewerId, p.them.userId)) {
        const trade = newTrade(
          `t-${p.key}`,
          { userId: viewerId, itemId: p.me.gives.item.id },
          { userId: p.them.userId, itemId: p.them.gives.item.id },
        );
        setMatches((m) => (m.some((x) => x.trade.id === trade.id) ? m : [{ trade, proposal: p }, ...m]));
        return "match";
      }
      return "pending";
    },
    [viewerId],
  );

  const undo = useCallback(() => {
    setSwipedByUser((s) => ({ ...s, [viewerId]: (s[viewerId] ?? []).slice(0, -1) }));
  }, [viewerId]);

  const advance: Store["advance"] = useCallback((tradeId, event) => {
    let error: string | null = null;
    setMatches((ms) =>
      ms.map((m) => {
        if (m.trade.id !== tradeId) return m;
        try {
          return { ...m, trade: transition(m.trade, event) };
        } catch (e) {
          error = (e as Error).message;
          return m;
        }
      }),
    );
    return error;
  }, []);

  const value: Store = {
    viewerId,
    setViewerId,
    mode,
    setMode,
    offerIds,
    toggleOffer: (id) => setOfferIds((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])),
    clearOffer: () => setOfferIds([]),
    swiped,
    swipe,
    undo,
    matches,
    advance,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}
