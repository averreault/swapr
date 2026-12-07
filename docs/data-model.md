# Data model notes

All demo data comes from the team's CSVs: `data/brands.csv`,
`fragrances.csv`, `users.csv` and `collection.csv` (20 brands, 68
fragrances, 20 users, 115 bottles). `scripts/build-fragrance-catalog.mjs`
turns them into a typed module, and `npm test` fails if that module is
stale. The row types are in
`packages/category-fragrance/src/rows.ts`. Building on the schema raised the
following decisions:

| Topic | What the demo does | Recommendation |
|---|---|---|
| **Accords** | The schema has notes but no accords. Accords are derived from the notes (`accords.ts`), with base notes weighted 1.0, middle 0.9 and top 0.7. | Keep deriving them, and maintain a controlled note vocabulary. Unknown notes are reported by the adapter (`warnings.unknownNotes`), and a test fails if seed notes are unmapped. |
| **How much the owner likes a bottle** | `collection.user_rating` (1–5) now exists in the CSV, `db/supabase.sql` and the app (stars on My shelf). The seed CSV column is still blank, so until someone rates a bottle the adapter infers it from `trade_status`: `not_available` → 4, `open` → 3, `want` → 2. | Fill in `user_rating` in `data/collection.csv` with real ratings. The Preference score depends on it. |
| **Product photos** | None in the data. The app draws a bottle from its concentration, tier, fill and accords. | Add `fragrances.image_url` (licensed photos). `BottleArt` already uses it when present. |
| **Retail size** | `retail_value` has no size. The generator applies the rule from `catalog.sql`'s comment: 100 ml, except MFK 70 ml and CDG 50 ml. | Add `fragrances.retail_size_ml`. |
| **Brand domain** | Carried through to the app (`meta.domain`) for logos. | No logos are fetched yet. Decide on a logo source with acceptable terms. |
| **Generic notes** | The CSV has some generic notes ("woody notes", "fruity notes", "gourmand accord"). Each maps to its family. | Fine for accords. Notes similarity treats them as their own tags. |
| **Resale history** | There's no table, so the demo synthesizes deterministic comps. | Add `price_comps` (see `db/schema.sql`). Valuation switches from retail-based to comps once there are 3 or more. |
| **Day / night, occasion** | Not in the schema. | Optional `occasion_*` vote columns would add a second ring to the season wheel at no UI cost. |
| **Rating scale** | `rating` is assumed to be 0–5. It is normalized so 3.0 maps to 0 and 4.5 to 1. | Confirm the source scale. |
| **Address** | Not used. | Keep it in a separate table with restricted access. It's only needed for shipping labels. |
| **Catalog source** | `catalog.sql` says the season votes and ratings are approximate estimates, to be replaced with Fragrantica data. | Fragrantica's terms don't allow commercial reuse without a license. Use a licensed feed or build our own catalog. |
| **Empty bottle weights** | Not in the data. The hub scale needs one (weight now − empty weight ÷ 0.87 g/ml = ml left), so for now the inspector weighs an empty reference bottle of the same model. | Add a `bottle_weights` table (fragrance_id, size_ml, empty_g with cap, source), measured at the hub over time. Then the inspector only weighs the traded bottle. |
| **Photo checks** | `photo_checks` (db/supabase.sql): every check /api/vision runs, written by the route itself, then attached to a bottle by id (`/api/checks`), so the browser can't edit findings. Without Supabase, kept in the browser (`swapr:checks`). Findings only, never the photos. | Keep hub photos in storage as dispute evidence. |
| **Team reviews** | `bottle_reviews` (db/supabase.sql): what the seller listed, why the scan couldn't verify it, the photo check and up to four photos (base64 JPEGs, 900 px) in JSONB. Without Supabase, kept in the browser (`swapr:reviews`). | Move the photos to Supabase Storage (keep paths in the row), add who decided, and lock `/review` and `PATCH /api/reviews` behind a team login. |
| **Buy new links** | `data/buy_links.csv`: for each fragrance, Jomashop and FragranceNet product pages, or the brand's own store when neither carries it. Every URL came from a web search result for that exact fragrance and concentration (the result title is kept in `matched_title`), never constructed. 67 of 68 fragrances have at least one; Series 3 Incense: Avignon has none, so its button is greyed out. | Re-check links periodically (`found_on` records when they were found); stores change URLs and stock. Wine has no links yet. |
