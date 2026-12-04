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
| 5 | Negotiate | `trade.ts` OFFER (either side, any cash; a new OFFER is a counter) / ACCEPT / DECLINE | Person | decline → no-deal → back to matching (or sell listing) |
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
5. **Web UI.** Write a `CategoryUI` (`apps/web/categories/types.ts`): wording,
   labels, colors, the item picture, the wheel's icons, amount text ("3 bottles
   · 98% condition"), price facts and any extra scorecard facts. See
   `categories/fragrance.tsx` and `categories/wine.tsx`.
6. **Register it** in `apps/web/lib/categories.ts` (id, logo word, tagline),
   `apps/web/lib/category.tsx` (the registry) and `apps/web/lib/db-schema.ts`
   (its Supabase tables). Add a theme under `:root[data-category="…"]` in
   `globals.css` if it should look different. No component names a category.

### How switching works

The active category is stored in the browser (`swapr:category` in
localStorage) and read once when the app's modules load. Switching saves the
choice and reloads, so the engine, charts and copy all start cleanly. Because
the server can't see localStorage, `CategoryGate` renders the app only after
mount, and an inline head script sets `<html data-category>` before first
paint so the theme doesn't flash. Each category saves separately (its own
localStorage key; on Supabase its own tables, chosen by the
`x-swapr-category` header).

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
- **Preference** (strategy "Preference Score"). `0.4·affinity + 0.4·taste
  similarity + 0.2·brand affinity`. Brand affinity is the user's average
  rating of bottles from the same brand (0.5 if they own none).
- **Discovery** (strategy "Discovery Score"). `0.35·novelty + 0.25·new notes
  + 0.15·new brand + 0.15·gap-fill + 0.1·exploration`. New notes is
  1 − the share of the candidate's notes already on the shelf; seasonal
  overlap comes in through novelty and gap-fill.
- **Value** (strategy "Value Score"). Fairness: 1 − |value gap| / larger value,
  from the valuations (retail, comps, size, fill, owner's price).
- **Trade Compatibility Score**, per side:
  `w_p·Preference + w_v·Value + w_d·Discovery`, weights by mode
  (`COMPATIBILITY_WEIGHTS` in `profile.ts`):

  | Mode | Preference | Value | Discovery |
  |---|---|---|---|
  | Familiar | 55% | 35% | 10% |
  | Balanced (MVP formula) | 40% | 35% | 25% |
  | Discovery | 25% | 35% | 40% |

- **Mutual score** (ranks the feed). The harmonic mean of both sides'
  compatibility scores, × (0.85 + 0.15·willingness) for want vs. open, ×
  the mode's **lane fit**. The harmonic mean keeps one-sided deals low.
  - The other collector's side is always scored in Balanced (we don't know
    their mode), so switching your mode only moves your side.
  - **Lane fit** (`laneFit`): Familiar wants preference ≥ discovery,
    Discovery wants discovery ≥ preference, Balanced wants them within 0.1.
    Off-lane trades are multiplied down (to as little as 0.5), not hidden.
    Without it a very fair trade tops every mode: on the seed data the
    Familiar and Discovery feeds shared their top pick 38% of the time; with
    it, 5%.
  - A re-rank shows each fragrance once (even from two owners) and keeps the
    feed from reusing the same outgoing bottle.
- **Recommendation** above is still used for catalog-wide suggestions (My
  shelf "round out your shelf"), where there is no trade and so no Value.

## Trade Success Probability

`successFunnel` (`matching.ts`) counts, per proposal: decided (a real user
swiped), liked, matched (both said yes), agreed, completed. Success rate =
matched / decided. Swipes store the mode and scores they were shown with, so
accepted vs. rejected outcomes can later fit the weights above. The
`trade_success` view in `db/supabase.sql` computes the same numbers in SQL.

## Persistence

`apps/web/lib/persistence.ts` has one interface with two backends: Supabase
(through the API routes in `apps/web/app/api/*`, service key on the server)
when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, otherwise the
browser's localStorage. Tables: `collection` (with `user_rating`), `swipes`,
`trades`; see `db/supabase.sql`.

The matcher compares every pair, which is fine at pilot scale. At scale,
pre-filter each user's candidates to the top-K from the recommender, using an
ANN index over `toVector`.

## Scent map projection

The map uses PCA (power iteration, no dependencies), not t-SNE or UMAP. Its
axes are linear, so they can be labeled ("← Summer · Musky … Gourmand ·
Winter →"). It is deterministic, and new listings can be projected without
refitting, so the map stays stable as inventory changes.
