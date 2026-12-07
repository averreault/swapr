# scent swapr · wine swapr

Built by QZips.
A marketplace for trading and selling bottles, with data-driven matching and
verified exchange. The engine doesn't know about any specific product, so the
same app runs more than one market:

- **scent swapr**: partly used fragrance bottles (rust-orange theme).
- **wine swapr**: sealed wine from people's cellars (dark-red theme).

Click the first word of the logo (**scent** ▾) to swap markets. The choice is
saved in your browser; each market keeps its own shelf / cellar, likes and trades.

```
packages/
  core/                 category-agnostic engine (no fragrance knowledge)
  category-fragrance/   fragrance plugin: DB row types, note→accord map, adapters
  category-wine/        wine plugin: DB row types, note→flavor map, aging/market price, adapters
data/                   team data: brands, fragrances, users, collection CSVs (source of truth)
data/wine/              wineries, wines, cellar CSVs + generated catalog.sql (users are shared)
scripts/                build-*-catalog.mjs: CSV → generated TS module; generate-wine-cellar.mjs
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

After editing `data/*.csv` or `data/wine/*.csv`, regenerate the catalog modules
(and `data/wine/catalog.sql`):

```bash
npm run data
```

```bash
npm run typecheck
```

Use **Viewing as** in the top bar to switch between the users in
`data/users.csv`.

## Put it online (a link for class)

The app is a standard Next.js app, so Vercel's free plan hosts it with no
code changes:

1. Sign in at vercel.com with the GitHub account that owns this repo.
2. **Add New → Project**, import `swapr`.
3. Set **Root Directory** to `apps/web` (leave the other build settings as detected).
4. Optional, under **Environment Variables**:
   - `ANTHROPIC_API_KEY` turns on photo checks. Also set
     `VISION_ACCESS_CODE` to any word, so only people you give it to can
     spend the key. Set a monthly spend limit in the Anthropic Console too.
   - Leave the Supabase variables unset for class: each visitor then gets
     their own copy of the demo in their browser. With Supabase set, everyone
     shares one database and, with no login, anyone can change anything.
5. **Deploy**. The link is `https://<project-name>.vercel.app`. Every push to
   `main` redeploys it.

## Saving data (Supabase)

With no setup, the app saves bottle edits, swipes and trades in your browser
(**Reset demo data** on the Trades page clears them). To save to Supabase so
everyone shares the same data:

1. Create a Supabase project.
2. In its SQL editor, run `data/catalog.sql`, then `db/supabase.sql`.
   (Already set up? Re-run `db/supabase.sql` and `db/supabase-wine.sql`
   after pulling: they're safe to re-run and add the newer tables and columns.)
   For wine, also run `data/wine/catalog.sql`, then `db/supabase-wine.sql`.
   Run the `catalog.sql` files only once: they drop and recreate the tables.
3. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   (Project Settings → API).
4. Restart `npm run dev`. The Trades page says "Saved to Supabase".

The browser never talks to Supabase directly: it calls the Next.js API
routes in `apps/web/app/api/*`, which use the service key on the server.
There is no login yet. Anyone who can open the app can act as any user,
so don't deploy it publicly with real data.

The server doesn't trust the browser's version of a trade: it re-applies the
trade's events itself (`replayTrade` in `packages/core/src/trade.ts`) and
refuses steps that aren't legal or that come from an out-of-date page. A bottle
in an open trade can't be edited or removed, one promised in an agreed trade
can't be traded elsewhere, and a completed trade moves each bottle to its new
owner.

## Photo checks (Claude vision)

Scanning a bottle, the seller's pre-check and the hub's photo check call
`apps/web/app/api/vision`, which sends the photos (scaled down to 1568 px) to
Claude and gets back structured findings: what the label reads, the batch
code, signs of a fake, how full it looks, and what the photos didn't show.
It's advice only. The seller confirms what it found, and at the hub a person
makes the pass / fail call. To turn it on, set `ANTHROPIC_API_KEY` in
`apps/web/.env.local` and restart. Without it, the scan fails: sellers enter
the bottle themselves and their photos go to the team review queue, and the
hub falls back to the scale and the inspector's eyes.

### Verified listings and the team review queue

A scan **verifies** a listing when it shows the listed item (a confident
match, no warnings, nothing that looks fake) with at least the listed amount
(the label size matches for fragrance; the fill is within twice the scale
tolerance). The rule is `verifyListing` in `packages/core/src/verification.ts`.
When it can't verify a listing, or the scan isn't available, the photos go to
our team: **Team review** (`/review`) lists them with the reasons, the seller's
note and the scan's findings, and someone approves or rejects. Each bottle on
My shelf shows **✓ Verified**, **✓ Verified by our team**, **⏳ With our team**
or **Not verified**. Editing a bottle's size or fill afterwards clears its
verification. A team rejection stands: a later scan can't overturn it,
only a new review can. Photo checks and reviews are saved to Supabase
(`photo_checks`, written by the vision route itself, and `bottle_reviews`) when
it's set up, so the other side of a trade and the hub see the same status;
else in the browser. Set `REVIEW_WEBHOOK_URL` (e.g. a Slack incoming
webhook) to get a message for each new one. There's no login yet, so anyone
can open `/review`.

## What's in the demo

| Screen | What it shows |
|---|---|
| **Discover** | Suggested trades as two equal-size cards: **your bottle** (left, static) and **theirs** (right). Each front shows the brand, the rating and number of ratings, fill and value, and the bottle's best season (icon badge). Tap theirs to flip it to its **scorecard**: description, color-coded Top / Heart / Base notes, retail price and price per fl oz, **Buy new** (verified Jomashop / FragranceNet / brand-store links, greyed out when none was found), and **how it fits your collection** (your shelf in blue, what it adds in green, its dominant accords highlighted in yellow). **Pass** or **Like bottle**; a like goes to that collector's Likes inbox; only if they accept does the negotiation open in Trades. Filter by **Any** bottle or **Select** specific bottles from your whole shelf. Up top: **We think you might love**, Hinge-style picks for bottles at least 80% similar to your taste (See it / Like bottle). Below: **Why this trade**, the bottle's pros, each with a ➕. |
| **Likes** | Your **inbox**, Hinge-style. **Liked you**: real likes other collectors sent for your bottles (nobody starts with any). Accept opens the negotiation in Trades for both of you; Pass declines. **You liked**: likes you sent that are waiting for an answer. Every demo account lives in this browser, so use **View as …** (or the Viewing as picker) to answer a like as the other collector. Cards flip to a scorecard (description, how it fits your collection, color-coded notes, what you give and get). |
| **My shelf** | **📷 Scan a bottle**: take a few photos and Claude's vision works out which one it is and how much is left; you confirm "Is this your bottle?" and "Is this how much is left?" (or fix either), then add it. The same scan is the bottle's photo pre-check (a ✓ / ! pill on the row); **📷 Verify** shows only on bottles that still need it (not verified yet, or turned down by the team); verified ones and ones with the team have nothing to redo. Every bottle is added from a scan: if it verifies the bottle (right one, at least the amount you listed) it's marked **✓ Verified**; if not, adding it sends the photos to our team to check by hand. Only if the scan can't run at all do you enter the bottle yourself, and then the photos go to our team too. **Not in our catalog? Request it** sends the team what it is (brand, name, concentration or vintage, size, photos); you see the answer under **Your catalog requests**. Your price is capped ($5,000 per fragrance bottle, $50,000 per wine lot) and the field says so. Your bottles first (rate 1–5, set trade status, edit size, fill and price, add or remove). Then the scent map, accord profile and season coverage. **To round out your shelf**: tap a suggestion to see its notes and the collectors who have it up for trade, and like their bottle from there. Each suggestion also has **Buy new**. |
| **Compare** | Any two products head to head: map, accords, seasons, similarity by feature, retail and per fl oz, nearest neighbors, and color-coded note pyramids with shared notes marked. |
| **Team review** | Team only, two queues. **Bottles to verify**: the scan couldn't verify them; see the photos, why, the seller's note and the scan's findings, then **Approve** or **Reject** (with a note the seller sees). **New item requests**: collectors asking for a fragrance or wine that isn't in the catalog; add it to `data/*.csv` (`npm run data`), then mark it **Added** or **Decline**. |
| **Trades** | **Pending trades** (anything in progress) and **Closed trades** (completed, rejected or cancelled, each with a status pill). Negotiations use the same cards and scorecard. Before the first offer, choose which of your bottles to offer. Then offer / counter / accept with cash (clearing the amount keeps the field open until you type one), ship to the hub, verify, settle. At **Verify** both bottles are at the hub and our team inspects them; the trade shows each one's status (demo: buttons stand in for the hub's pass / fail). Team-only success metrics are folded into a collapsed internal section. |

## Wine swapr

Same screens, same engine; what changes is in `packages/category-wine` and
`apps/web/categories/wine.tsx`.

| | Fragrance | Wine |
|---|---|---|
| Item | one partly used bottle | a **lot**: N sealed bottles of one wine and vintage |
| Size × fill | ml × % left | **bottles** × **condition** (fill level, cork, label, storage) |
| Radar | 12 accords from the note pyramid | 12 flavor families (citrus … black fruit … oak, earth, mineral) from the tasting notes |
| Notes | top / heart / base | fruit (primary) / craft (secondary: oak, lees) / aged (tertiary) |
| Wheel | seasons | food pairing (seafood, poultry, red meat, cheese, spicy, dessert) |
| Other features | gender lean, concentration | type (red, white, rosé, sparkling, dessert, fortified), body, tannin, acidity, sweetness |
| Price | retail; used bottles sell below it | release price; **market price** rises while a wine is still improving (icon 5%/yr, classic 3.5%…), falls past its drinking window |
| Scorecard extras | retail per fl oz | vintage and age, region and country, grapes, ABV, critic points, structure, **drinking window** (hold / ready / peak / drink soon / past) |
| Discovery boost | niche and indie houses | natural and small grower-producers |

Data: 36 wineries and 65 wines (real producers; prices, ratings and pairings
are approximate demo estimates) in `data/wine/*.csv`. The cellars are fake,
generated by `npm run data:wine-cellar`: each collector gets a taste persona
(Bordeaux lover, Burgundy fan, bubbles and whites, sweet and aromatic,
everyday, natural explorer…), so tastes hang together. Resale comps are
synthetic, scattered around the market price.

Prototype limits: a lot trades as a whole (no splitting 6 bottles into 3 + 3),
every bottle is 750 ml, and "today" is fixed at 2026 for ages and windows.

See [`docs/visualization.md`](docs/visualization.md) for the design reasoning
behind each chart, and [`docs/architecture.md`](docs/architecture.md) for how
to add a category.
