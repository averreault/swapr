# Architecture

This follows the deck's nine modules. Each block from the business logic maps
to a module in `packages/core`, and the category-specific parts sit behind a
plugin.

| # | Module | Where | Rule / Model / Person | Fallback |
|---|---|---|---|---|
| 1 | Intake | `CatalogRepository.search` (port) | Rule | manual entry, flagged |
| 2 | Valuation | `core/valuation.ts` `valueItem` | Rule | retail × fill × discount when < 3 comps |
| 3 | Matching | `core/profile.ts` + `core/matching.ts` | Model | cold start uses the community rating |
| 4 | Swipe | `SwipeRepository`, `isMutualMatch` | Person | next proposal |
| 5 | Negotiate | `trade.ts` OFFER / ACCEPT / DECLINE | Person | decline → no-deal → sell listing |
| 6 | Exchange | `ShippingProvider` (port) | Rule | retry, then a manual label |
| 7 | Verify | `fillWithinTolerance` + INSPECTED | Person | fail → dispute; nothing ships |
| 8 | Settle | `PaymentProvider` escrow (port) | Rule | no release until both checks pass |
| 9 | Rate | `User.reputation` | Rule | neutral default |

## Adding a category

A category is a `CategoryPlugin` (`core/types.ts`) plus a data loader:

1. **Features.** Describe items with the generic feature kinds:
   `weighted-set` (accords, materials), `distribution` (seasons, occasions;
   set `cyclic` if it wraps around), `scalar` (concentration, condition) and
   `tags` (notes). Similarity, profiles, gaps, the radar, the wheel and the
   map all work from this schema.
2. **Valuation params.** Unit, no-comp discount, fill or condition
   uncertainty, size elasticity.
3. **Viz hints.** Which feature the radar draws, which the wheel draws, and
   the item nouns.
4. **Adapter.** Map that category's DB rows to `CatalogEntry` and `OwnedItem`.
5. Swap the import in `apps/web/lib/category.ts`. No other web file names the
   category.

Sneakers, for example: `weighted-set` style tags (runner, court, chunky…),
`distribution` over seasons, `scalar` condition (DS → beater), and `tags` for
colorways. Valuation uses size elasticity 0, because a size 10 isn't
"cheaper per unit".

## Scores (all 0..1)

- **Affinity.** Similarity to bottles you rated 4–5, minus similarity to ones
  you rated 1–2.
- **Similarity (shown to users).** Closeness to your *overall taste*: a
  profile of every bottle you own, weighted by rating (5★ = 3, 4★ = 2,
  3★ = 1, 2★ = 0.25, 1★ = 0), compared feature by feature
  (`tasteSimilarity`). The closest single bottle is still computed for the
  "closest bottle on your shelf" line.
- **Novelty.** How far it is from both your 2 closest bottles and your
  overall taste.
- **Gap-fill.** The share of the candidate that lands in categories your
  shelf is short on.
- **Serendipity**, shown as "Something new you'll like". √(affinity ×
  novelty), scaled, plus a gap bonus. Both a clone (novelty 0) and a total
  stranger (affinity 0) score 0.
- **Certainty (A–F).** Log of the review count combined with brand trust.
- **Recommendation**, set by mode. Here `fit` = ½·affinity + ½·taste
  similarity.
  - **Familiar:** `0.85·fit + 0.15·rating`, damped by data certainty (low
    risk).
  - **Balanced:** `0.5·fit + 0.3·gap-fill + 0.2·serendipity`.
  - **Discovery:** `0.4·novelty + 0.3·serendipity + 0.15·exploration +
    0.15·rating`. Exploration comes from the plugin's `explorationBoost`;
    for fragrance that's niche 1, indie 0.8, designer 0.2, clone and
    celebrity 0.1.
- **Mutual score.** The harmonic mean of both sides' recommendations, damped
  by value fairness and willingness (want vs. open). A re-rank keeps the feed
  from reusing the same outgoing bottle.

The matcher compares every pair, which is fine at pilot scale. At scale,
pre-filter each user's candidates to the top-K from the recommender, using an
ANN index over `toVector`.

## Scent map projection

The map uses PCA (power iteration, no dependencies), not t-SNE or UMAP. Its
axes are linear, so they can be labeled ("← Summer · Musky … Gourmand ·
Winter →"). It is deterministic, and new listings can be projected without
refitting, so the map stays stable as inventory changes.
