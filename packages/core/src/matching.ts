import { clamp01 } from "./features";
import {
  compatibilityScore,
  scoreCandidate,
  type CandidateScores,
  type Compatibility,
  type RecommendationMode,
  type ResolvedItem,
} from "./profile";
import type { CatalogEntry, CategoryPlugin, OwnedItem, PriceComp } from "./types";
import { valueItem, type Valuation } from "./valuation";

export interface TradeSide {
  userId: string;
  /** What this side gives. */
  gives: ResolvedItem;
  givesValue: Valuation;
  /** How good the item they *receive* is for them. */
  receivesScores: CandidateScores;
  /**
   * Trade Compatibility Score for this side: weighted Preference, Value and
   * Discovery, with the weights set by the mode.
   */
  compatibility: Compatibility;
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
  /** Recommendation mode the scores were computed in. */
  mode: RecommendationMode;
  /**
   * Two-sided score used to rank the feed: the harmonic mean of both sides'
   * Trade Compatibility Scores, nudged by trade willingness (want vs. open).
   */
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
  /**
   * Default true: one card per fragrance, spread across my outgoing items
   * (the Discover feed). false: every pairing, best first (for looking up a
   * specific bottle's best trade).
   */
  diversify?: boolean;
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
 * How well an incoming item fits the mode's lane, as a ranking multiplier.
 * Familiar wants items that are more familiar than new (preference above
 * discovery); Discovery wants the opposite; Balanced wants the middle, where
 * the two are about even.
 * Off-lane trades are pushed down, not hidden, so a small shelf still gets a
 * feed. Without this, a very fair trade tops every mode.
 */
export const LANE_PENALTY = 0.5;
/** Balanced's lane: preference and discovery within this much of each other. */
export const BALANCED_BAND = 0.1;
export function laneFit(mode: RecommendationMode, s: Pick<CandidateScores, "preference" | "discovery">): number {
  const gap = s.preference - s.discovery;
  const lean = mode === "familiar" ? gap : mode === "discovery" ? -gap : BALANCED_BAND - Math.abs(gap);
  return lean >= 0 ? 1 : Math.max(LANE_PENALTY, 1 + 3 * lean);
}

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
  // An explicit selection can include any of my items, even ones marked
  // "keep": choosing it is the owner saying they'd trade it after all.
  const myTradeable =
    offer.size > 0
      ? myItems.filter((r) => offer.has(r.item.id))
      : myItems.filter((r) => AVAILABILITY_BOOST[r.item.availability] > 0);
  const myWillingness = (r: ResolvedItem) =>
    offer.has(r.item.id) ? Math.max(AVAILABILITY_BOOST[r.item.availability], AVAILABILITY_BOOST["open-to-trade"]) : AVAILABILITY_BOOST[r.item.availability];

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
        // Score for them as if they've already given their item away. We don't
        // know which mode they browse in, so their side is always Balanced:
        // otherwise the viewer's mode would move both sides at once.
        const forThemAdj = scoreCandidate(plugin, theirItems, mine.entry, {
          mode: "balanced",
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

        const mode = input.mode ?? "balanced";
        // Value Score = fairness: 1 when both bottles are worth the same.
        const myCompat = compatibilityScore(forMe, fairness, mode);
        const theirCompat = compatibilityScore(forThemAdj, fairness, "balanced");
        const willingness =
          myWillingness(mine) * AVAILABILITY_BOOST[theirs.item.availability];
        // Harmonic mean: a trade only ranks high when it's good for BOTH sides.
        const mutualScore =
          harmonic(myCompat.score, theirCompat.score) * (0.85 + 0.15 * willingness) * laneFit(mode, forMe);

        const proposal: TradeProposal = {
          key: proposalKey(mine.item.id, theirs.item.id),
          me: { userId: viewerId, gives: mine, givesValue: myVal, receivesScores: forMe, compatibility: myCompat },
          them: { userId: otherId, gives: theirs, givesValue: theirVal, receivesScores: forThemAdj, compatibility: theirCompat },
          fairness,
          suggestedCash,
          mode,
          mutualScore,
        };
        all.push(proposal);
      }
    }
  }

  if (input.diversify === false) return all.sort((a, b) => b.mutualScore - a.mutualScore).slice(0, input.limit ?? 30);
  return diversify(all, input.limit ?? 30);
}

/**
 * Greedy re-rank. Each incoming product appears once (its best pairing), and the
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
    // One card per incoming product: two people offering the same fragrance
    // would otherwise show up as back-to-back duplicates.
    for (let i = pool.length - 1; i >= 0; i--)
      if (pool[i]!.them.gives.entry.id === pick!.them.gives.entry.id) pool.splice(i, 1);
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
  /** Mode the proposal was shown in, and its scores then (for learning later). */
  mode?: RecommendationMode;
  compatibility?: number;
  mutualScore?: number;
  /** True for the demo's simulated counterpart, not a real person's swipe. */
  simulated?: boolean;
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
  remove(userId: string, key: string) {
    this.rows.delete(`${userId}|${key}`);
  }
  all() {
    return [...this.rows.values()];
  }
}

// ---------------------------------------------------------------------------
// Trade Success Probability (the strategy's key metric)
// ---------------------------------------------------------------------------

export interface SuccessFunnel {
  /** Proposals a real user decided on (swiped yes or no). */
  decided: number;
  /** Of those, the ones the user said yes to. */
  liked: number;
  /** Proposals where both sides said yes (a match). */
  matched: number;
  /** Matches that reached an agreed deal. */
  agreed: number;
  /** Trades completed end to end. */
  completed: number;
  /** matched / decided: the share of shown trades both users accept. */
  successRate: number;
}

/**
 * Trade Success Probability, measured: a successful recommendation is a trade
 * both users accept. Counts are per proposal (a pair of items), so each trade
 * counts once no matter how many people swiped on it.
 */
export function successFunnel(
  swipes: readonly SwipeRecord[],
  trades: readonly { proposalKey: string; state: string; history: readonly { state: string }[] }[],
): SuccessFunnel {
  const real = swipes.filter((s) => !s.simulated);
  const decidedKeys = new Set(real.map((s) => s.proposalKey));
  const likedKeys = new Set(real.filter((s) => s.decision === "yes").map((s) => s.proposalKey));
  const tradeKeys = trades.filter((t) => decidedKeys.has(t.proposalKey));
  const reached = (t: (typeof trades)[number], s: string) => t.state === s || t.history.some((h) => h.state === s);
  const matched = tradeKeys.length;
  return {
    decided: decidedKeys.size,
    liked: likedKeys.size,
    matched,
    agreed: tradeKeys.filter((t) => reached(t, "agreed")).length,
    completed: tradeKeys.filter((t) => reached(t, "completed")).length,
    successRate: decidedKeys.size ? matched / decidedKeys.size : 0,
  };
}

/** Returns true when both parties have said yes to the same pair of items. */
export function isMutualMatch(repo: SwipeRepository, key: string, a: string, b: string) {
  return repo.get(a, key)?.decision === "yes" && repo.get(b, key)?.decision === "yes";
}
