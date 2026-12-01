# scent swapr

Built by QZips. 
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

Use **Viewing as** in the top bar to switch between the users in
`data/users.csv`.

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
| **Discover** | Suggested trades as two equal-size cards: **your bottle** (left, static) and **theirs** (right). Each front shows the brand, the rating and number of ratings, fill and value, and the bottle's best season (icon badge). Tap theirs to flip it to its **scorecard**: description, color-coded Top / Heart / Base notes, retail price and price per fl oz, and **how it fits your collection** (your shelf in blue, what it adds in green, its dominant accords highlighted in yellow). **Pass** or **Like bottle**; a like goes to that collector's Likes inbox; only if they accept does the negotiation open in Trades. Filter by **Any** bottle or **Select** specific bottles from your whole shelf. Up top: **We think you might love**, Hinge-style picks for bottles at least 80% similar to your taste (See it / Like bottle). Below: **Why this trade**, the bottle's pros, each with a ➕. |
| **Likes** | Your **inbox**, Hinge-style. **Liked you**: real likes other collectors sent for your bottles (nobody starts with any). Accept opens the negotiation in Trades for both of you; Pass declines. **You liked**: likes you sent that are waiting for an answer. Every demo account lives in this browser, so use **View as …** (or the Viewing as picker) to answer a like as the other collector. Cards flip to a scorecard (description, how it fits your collection, color-coded notes, what you give and get). |
| **My shelf** | Your bottles first (rate 1–5, set trade status, edit size, fill and price, add or remove). Then the scent map, accord profile and season coverage. **To round out your shelf**: tap a suggestion to see its notes and the collectors who have it up for trade, and like their bottle from there. |
| **Compare** | Any two products head to head: map, accords, seasons, similarity by feature, retail and per fl oz, nearest neighbors, and color-coded note pyramids with shared notes marked. |
| **Trades** | **Pending trades** (anything in progress) and **Closed trades** (completed, rejected or cancelled, each with a status pill). Negotiations use the same cards and scorecard. Before the first offer, choose which of your bottles to offer. Then offer / counter / accept with cash (clearing the amount keeps the field open until you type one), ship to the hub, verify, settle. Team-only success metrics are folded into a collapsed internal section. |

See [`docs/visualization.md`](docs/visualization.md) for the design reasoning
behind each chart, and [`docs/architecture.md`](docs/architecture.md) for how
to add a category.
