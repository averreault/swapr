# QZips (swapr)

A marketplace for trading and selling partly used bottles, with data-driven
matching and verified exchange. The demo category is **fragrance**. The engine
doesn't know about any specific category, so other products can plug in later.

```
packages/
  core/                 category-agnostic engine (no fragrance knowledge)
  category-fragrance/   fragrance plugin: DB row types, note→accord map, adapters
data/                   team data: brands, fragrances, users, collection CSVs (source of truth)
scripts/                build-fragrance-catalog.mjs: CSV → generated TS module
apps/
  web/                  Next.js demo: Discover, My shelf, Compare, Trades
db/schema.sql           Postgres schema (team design + proposed additions)
docs/                   architecture, data model, visualization concepts
```

## Run it

```bash
npm install
```

```bash
npm run dev        # http://localhost:3000
```

```bash
npm test           # checks the generated catalog is in sync, then runs tests
```

After editing `data/*.csv`, regenerate the catalog module:

```bash
npm run data
```

```bash
npm run typecheck
```

Use **Viewing as** in the top bar to switch between the 20 users in
`data/users.csv`. Each entry shows a taste summary computed from that user's
collection.

## Saving data (Supabase)

With no setup, the app saves bottle edits, swipes and trades in your browser
(**Reset demo data** on the Trades page clears them). To save to Supabase so
everyone shares the same data:

1. Create a Supabase project.
2. In its SQL editor, run `data/catalog.sql`, then `db/supabase.sql`.
   Run `catalog.sql` only once: it drops and recreates the tables.
3. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   (Project Settings → API).
4. Restart `npm run dev`. The Trades page says "Saved to Supabase".

The browser never talks to Supabase directly: it calls the Next.js API
routes in `apps/web/app/api/*`, which use the service key on the server.
There is no login yet. Anyone who can open the app can act as any user,
so don't deploy it publicly with real data.

## What's in the demo

| Screen | What it shows |
|---|---|
| **Discover** | Each trade card leads with its **Trade compatibility** score, broken into Preference, Value and Discovery with the weights for the current mode (Balanced is 40 / 35 / 25), plus the score for the other collector. Three recommendation modes: **Familiar** (close to what you rate highly), **Balanced** (keeps preference fit, adds diversity) and **Discovery** (unlike your shelf, favors niche houses). The mode re-ranks the feed and picks the card's headline score: Similarity to your overall taste, "Something new you'll like", or both. Each swipe-style trade card also has a fill gauge, both valuations on one scale with a suggested cash top-up, and notes that are new to you vs. notes you already own. Next to each card, a **Why this trade** panel shows the scent map with a trade arrow, an accord radar (now, incoming, after the trade), a season wheel, and a feature-by-feature comparison with your overall taste. Chips let you restrict trades to specific bottles. |
| **Likes** | Hinge-style "Liked you" grid: collectors who want one of your bottles. Each card shows a picture of their bottle (generated from its concentration, brand tier, fill level and accords until there are real photos) and its name. Tap it to flip to the data: lead scores for your mode, an accord radar against your shelf, a season wheel and the value balance. **Match** opens a trade, **Pass** removes the card, **Details** opens the full breakdown. "You liked" lists your pending right swipes. |
| **My shelf** | Edit your collection: rate each bottle 1–5, set its trade status, edit size, fill and your price, add or remove bottles. Also: collection value with margin of error, your style, gaps, where your shelf sits on the map, and picks that would round it out. |
| **Compare** | Any two products head to head, the nearest neighbors (including much cheaper clones), and the note pyramids side by side. |
| **Trades** | **Trade success** funnel (decided → both said yes → agreed → completed, overall and per mode). Then each trade's lifecycle: offer any cash amount → counter → accept / decline → labels → inbound → verify (yes/no) → settle. Declining ends in "no deal" with **Back to matching**, which reopens Discover for that bottle. |

See [`docs/visualization.md`](docs/visualization.md) for the design reasoning
behind each chart, and [`docs/architecture.md`](docs/architecture.md) for how
to add a category.
