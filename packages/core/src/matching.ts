import { clamp01 } from "./features";
import { scoreCandidate, type CandidateScores, type RecommendationMode, type ResolvedItem } from "./profile";
import type { CatalogEntry, CategoryPlugin, OwnedItem, PriceComp } from "./types";
import { valueItem, type Valuation } from "./valuation";

export interface TradeSide {
  userId: string;
  /** What this side gives. */
  gives: ResolvedItem;
  givesValue: Valuation;
  /** How good the item they *receive* is for them. */
  receivesScores: CandidateScores;
}

export interface TradeProposal {
  /** Stable key for the pair of items, independent of who's viewing. */
  key: string;
  /** Viewer's side. */
  me: TradeSide;
  them: TradeSide;
  /** 0..1, 1 = values identical. */
  fairness: number;
  /**
   * Suggested cash to balance the trade, from me to them (negative = they pay
   * me). Zero when values are within each other's margin of error.
   */
  suggestedCash: number;
  /** Two-sided score used to rank the feed. */
  mutualScore: number;
}

export interface MatchInput {
  plugin: CategoryPlugin;
  catalog: ReadonlyMap<string, CatalogEntry>;
  comps: readonly PriceComp[];
  /** All items on the platform, grouped by owner. */
  itemsByUser: ReadonlyMap<string, readonly OwnedItem[]>;
  viewerId: string;
  /** Restrict to trades of these viewer items (the "select items to trade" flow). */
  offerItemIds?: readonly string[];
  mode?: RecommendationMode;
  limit?: number;
}

export const proposalKey = (a: string, b: string) => [a, b].sort().join("~");

const AVAILABILITY_BOOST: Record<OwnedItem["availability"], number> = {
  "want-to-trade": 1,
  "open-to-trade": 0.85,
  keep: 0,
};

function resolve(items: readonly OwnedItem[], catalog: ReadonlyMap<string, CatalogEntry>) {
  const out: ResolvedItem[] = [];
  for (const item of items) {
    const entry = catalog.get(item.catalogId);
    if (entry) out.push({ item, entry });
  }
  return out;
}

const harmonic = (a: number, b: number) => (a + b > 0 ? (2 * a * b) / (a + b) : 0);

/**
 * Two-sided matcher (module 3). For every pair (my tradeable item, their
 * tradeable item) it scores the trade from both perspectives and only keeps
 * pairs that are good for both: the harmonic mean punishes one-sided deals.
 *
 * Brute force is fine at pilot scale (users x items^2 in the low millions).
 * At scale, pre-filter candidates per user with the recommender (top-K
 * catalog entries) and an ANN index over feature vectors.
 */
export function findTrades(input: MatchInput): TradeProposal[] {
  const { plugin, catalog, comps, itemsByUser, viewerId } = input;
  const myItems = resolve(itemsByUser.get(viewerId) ?? [], catalog);
  const myCatalogIds = new Set(myItems.map((r) => r.entry.id));
  const offer = new Set(input.offerItemIds ?? []);
  const myTradeable = myItems.filter(
    (r) =>
      AVAILABILITY_BOOST[r.item.availability] > 0 && (offer.size === 0 || offer.has(r.item.id)),
  );

  const valueCache = new Map<string, Valuation>();
  const valueOf = (r: ResolvedItem) => {
    let v = valueCache.get(r.item.id);
    if (!v) {
      v = valueItem(r.item, r.entry, comps, plugin.valuation);
      valueCache.set(r.item.id, v);
    }
    return v;
  };

  const all: TradeProposal[] = [];

  for (const [otherId, otherRaw] of itemsByUser) {
    if (otherId === viewerId) continue;
    const theirItems = resolve(otherRaw, catalog);
    const theirCatalogIds = new Set(theirItems.map((r) => r.entry.id));
    const theirTradeable = theirItems.filter((r) => AVAILABILITY_BOOST[r.item.availability] > 0);

    for (const mine of myTradeable) {
      if (theirCatalogIds.has(mine.entry.id)) continue; // they already own it

      for (const theirs of theirTradeable) {
        if (myCatalogIds.has(theirs.entry.id)) continue; // I already own it
        const forMe = scoreCandidate(plugin, myItems, theirs.entry, {
          mode: input.mode,
          excludeItemIds: [mine.item.id],
        });
        // Score for them as if they've already given their item away.
        const forThemAdj = scoreCandidate(plugin, theirItems, mine.entry, {
          mode: input.mode,
          excludeItemIds: [theirs.item.id],
        });

        const myVal = valueOf(mine);
        const theirVal = valueOf(theirs);
        const fairness = clamp01(
          1 - Math.abs(myVal.estimate - theirVal.estimate) / Math.max(myVal.estimate, theirVal.estimate, 1),
        );
        const gap = theirVal.estimate - myVal.estimate;
        const tolerance = Math.max(myVal.estimate * myVal.margin, theirVal.estimate * theirVal.margin) * 0.5;
        const suggestedCash = Math.abs(gap) <= tolerance ? 0 : Math.round(gap / 5) * 5;

        const willingness =
          AVAILABILITY_BOOST[mine.item.availability] * AVAILABILITY_BOOST[theirs.item.availability];
        // Cash can bridge value gaps, so fairness only dampens, never vetoes.
        const mutualScore =
          harmonic(forMe.recommendation, forThemAdj.recommendation) *
          (0.8 + 0.2 * fairness) *
          (0.7 + 0.3 * willingness);

        const proposal: TradeProposal = {
          key: proposalKey(mine.item.id, theirs.item.id),
          me: { userId: viewerId, gives: mine, givesValue: myVal, receivesScores: forMe },
          them: { userId: otherId, gives: theirs, givesValue: theirVal, receivesScores: forThemAdj },
          fairness,
          suggestedCash,
          mutualScore,
        };
        all.push(proposal);
      }
    }
  }

  return diversify(all, input.limit ?? 30);
}

/**
 * Greedy re-rank. Each incoming item appears once (its best pairing), and the
 * feed doesn't ask you to give away the same item ten times in a row: each
 * prior use of an outgoing item discounts the next by 15%.
 */
function diversify(proposals: TradeProposal[], limit: number): TradeProposal[] {
  const pool = [...proposals];
  const uses = new Map<string, number>();
  const out: TradeProposal[] = [];
  const eff = (p: TradeProposal) => p.mutualScore * Math.pow(0.85, uses.get(p.me.gives.item.id) ?? 0);
  while (pool.length && out.length < limit) {
    let bi = 0;
    for (let i = 1; i < pool.length; i++) if (eff(pool[i]!) > eff(pool[bi]!)) bi = i;
    const [pick] = pool.splice(bi, 1);
    out.push(pick!);
    for (let i = pool.length - 1; i >= 0; i--)
      if (pool[i]!.them.gives.item.id === pick!.them.gives.item.id) pool.splice(i, 1);
    uses.set(pick!.me.gives.item.id, (uses.get(pick!.me.gives.item.id) ?? 0) + 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Swipe ledger (module 4): mutual yes = match
// ---------------------------------------------------------------------------

export type SwipeDecision = "yes" | "no";

export interface SwipeRecord {
  userId: string;
  proposalKey: string;
  decision: SwipeDecision;
  at: string;
}

export interface SwipeRepository {
  record(r: SwipeRecord): void;
  get(userId: string, proposalKey: string): SwipeRecord | undefined;
  forProposal(proposalKey: string): SwipeRecord[];
}

export class InMemorySwipeRepository implements SwipeRepository {
  private rows = new Map<string, SwipeRecord>();
  record(r: SwipeRecord) {
    this.rows.set(`${r.userId}|${r.proposalKey}`, r);
  }
  get(userId: string, key: string) {
    return this.rows.get(`${userId}|${key}`);
  }
  forProposal(key: string) {
    return [...this.rows.values()].filter((r) => r.proposalKey === key);
  }
}

/** Returns true when both parties have said yes to the same pair of items. */
export function isMutualMatch(repo: SwipeRepository, key: string, a: string, b: string) {
  return repo.get(a, key)?.decision === "yes" && repo.get(b, key)?.decision === "yes";
}
