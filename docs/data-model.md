# Data model notes

The demo uses the team's schema (`brands`, `fragrances`, `users`,
`collection`) as-is. The row types are in
`packages/category-fragrance/src/rows.ts`, and the seed data is written in
those shapes. Building on it raised the following decisions:

| Topic | What the demo does | Recommendation |
|---|---|---|
| **Accords** | The schema has notes but no accords. Accords are derived from the notes (`accords.ts`), with base notes weighted 1.0, middle 0.9 and top 0.7. | Keep deriving them, and maintain a controlled note vocabulary. Unknown notes are reported by the adapter (`warnings.unknownNotes`), and a test fails if seed notes are unmapped. |
| **How much the owner likes a bottle** | The plan asks for a 1–5 "love it" rating, but `collection` has no column for it. | Add `collection.user_rating`. Without it, every bottle counts as neutral and affinity is weaker. |
| **Retail size** | `retail_value` has no size, so the demo assumes 100 ml. | Add `fragrances.retail_size_ml`. |
| **Resale history** | There's no table, so the demo synthesizes deterministic comps. | Add `price_comps` (see `db/schema.sql`). Valuation switches from retail-based to comps once there are 3 or more. |
| **Day / night, occasion** | Not in the schema. | Optional `occasion_*` vote columns would add a second ring to the season wheel at no UI cost. |
| **Rating scale** | `rating` is assumed to be 0–5. It is normalized so 3.0 maps to 0 and 4.5 to 1. | Confirm the source scale. |
| **Address** | Not used. | Keep it in a separate table with restricted access. It's only needed for shipping labels. |
| **Catalog source** | The seed data is hand-compiled and illustrative. It was not scraped. | Fragrantica's terms don't allow commercial reuse without a license. Use a licensed feed or build our own catalog. |
