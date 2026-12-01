# QZips (swapr)

A marketplace for trading and selling partly used bottles, with data-driven
matching and verified exchange. The demo category is **fragrance**. The engine
doesn't know about any specific category, so other products can plug in later.

```
packages/
  core/                 category-agnostic engine (no fragrance knowledge)
  category-fragrance/   fragrance plugin: DB row types, note→accord map, seed data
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
npm test           # engine + seed tests
```

```bash
npm run typecheck
```

Use **Viewing as** in the top bar to switch personas. Avery, who owns only
winter scents, shows the gap-filling story best.

## What's in the demo

| Screen | What it shows |
|---|---|
| **Discover** | Swipe-style trade cards with Match, Similarity, Serendipity and data grade scores, a fill gauge, both valuations on one scale with a suggested cash top-up, and notes that are new to you vs. notes you already own. Next to each card, a **Why this trade** panel shows the scent map with a trade arrow, an accord radar (now, incoming, after the trade) and a season wheel. A discovery dial runs from familiar to adventurous, and chips let you restrict trades to specific bottles. |
| **My shelf** | Collection value with margin of error, your style, gaps, where your shelf sits on the map, and picks that would round it out. |
| **Compare** | Any two products head to head, the nearest neighbors (including much cheaper clones), and the note pyramids side by side. |
| **Trades** | The trade lifecycle as a state machine: offer → accept → labels → inbound → verify (yes/no) → settle, with the dispute and no-deal branches. |

See [`docs/visualization.md`](docs/visualization.md) for the design reasoning
behind each chart, and [`docs/architecture.md`](docs/architecture.md) for how
to add a category.
