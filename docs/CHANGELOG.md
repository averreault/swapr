# scent swapr: change log

Every change made while iterating on the app, oldest first, with what it
aimed to fix. Commit hashes are on `main`.

| # | Commit | Change | What it aimed to fix |
|---|---|---|---|
| 1 | `0a07963` | Category-agnostic core and fragrance plugin | Gave the platform a reusable engine (matching, valuation, scoring) so other product categories can plug in later. |
| 2 | `2377ab3` | Discovery and comparison web demo, DB schema, docs | Turned the plan into something you can click through, with the scent map, accord radar, season wheel and trade cards. |
| 3 | `abbab98` | Team catalog from `data/*.csv`; Familiar / Balanced / Discovery modes | Replaced placeholder data with the team's catalog and let users choose between "something familiar" and "something new". |
| 4 | `9a6a65d` | Users and collections from `data/*.csv` | Replaced demo personas with the team's real users and bottles. |
| 5 | `e8b5f72` | Hinge-style Likes with flip cards | Added the likes list where tapping a card flips it to the data. |
| 6 | `6008538` | Compatibility score, shelf editing, Supabase, negotiation *(PR #1)* | Added the trade compatibility score, editable shelves, saved data and cash negotiation. |
| 7 | `ec4c191` | Side-by-side trade cards, distinct modes, bug fixes *(PR #1)* | Showed both bottles in a trade side by side and made the three modes give clearly different results. |
| 8 | `dec973a` | Info tooltips and cartoon accord icons | Explained what each score, feature and chart means. |
| 9 | `04aa1a1` | Accord pictures only inside each accord's tooltip | Kept the charts clean by showing each accord's picture only when you hover its ⓘ. |
| 10 | `ae87ab0` | Merge PR #1 and carry tooltips onto the new cards | Combined the two lines of work without losing either. |
| 11 | `6c74100` | Like-based flow, scorecards, rename to **scent swapr** | Replaced instant trades with likes, added season icons and color-coded notes, hid internal scores, and renamed the app. |
| 12 | `1912655` | Equal-size trade cards, like-bottle only, scorecard polish | Made both trade cards the same size, allowed liking bottles only, and tidied the scorecard (rating, fit graph, ➕ pros). |
| 13 | `5fd302f` | Fix auto-approved likes; drop brand trust and season wheel from scorecards | Stopped likes turning into trades by themselves, and simplified the scorecard. |
| 14 | `ad0fa9c` | Fit graph above the notes; colored dominant-accord labels | Put the most useful chart first and replaced the yellow highlight with colored text. |
| 15 | `70b8bfd` | Likes as a real inbox; small visual fixes | Made a like reach the other person to accept or pass, instead of a fake inbox that every user started with. |
| 16 | `2152d07` | Pending / Closed trades, cash input fix, "We think you might love" | Separated finished trades from active ones, stopped the cash field resetting to "Even swap", and added Hinge-style top picks. |
| 17 | `3298e25` | Wine swapr: a second market behind a logo switcher *(separate session)* | Proved the platform works beyond fragrance by adding wine as a second category. |
| 18 | `23bd4c3` | Buy new on scorecards and shelf suggestions | Let people check the retail price themselves, or buy brand new if they don't like the used offer. |
| 19 | `f5cc5b3` | Photo checks: scan to add, seller pre-check, hub inspection with a scale | Made it harder to list or trade a fake or an emptier bottle than listed. Adding a bottle now starts from photos and asks "is this your bottle?" and "is this how much is left?". |
| 20 | `c491d32` | Verified listings, and a team review queue for the rest | A scan now verifies a listing (right bottle, at least the amount listed) or says why it can't. Bottles it can't verify, or that couldn't be scanned, go to our team with the photos to check by hand (**Team review**). Each bottle shows Verified / Verified by our team / With our team / Not verified. |
| 21 | `7022bb1` | Adding a bottle always starts from a scan | Made every listing go through verification; entering a bottle yourself is only possible when the scan can't run, and then the photos go to the team. |
| 22 | `8e214b2` | Pressure test: trades, verification and server checks | Fixed holes found in a full review. Trades: a mutual like opens the trade, a bottle can't be promised to two trades, completed trades move bottles to their new owners, bottles in a trade are locked, undo and cancel no longer strand likes, a renegotiated dispute no longer gets stuck, cash is capped, and the server replays each trade's events instead of trusting the browser. Verification: wine lots must show every bottle, the label size must be readable, a check can't carry over to another listing or a reused id, a team rejection can't be overturned by a later scan, and checks are saved on the server. Plus input validation, rate limits and crash-proofing for corrupted saved data. |
| 23 | `6f2c9ba`, `bcaa343` | Ready to host: deploy steps, optional photo-check access code, Vercel build fix | Let the team share a public link for class: the web app now builds on its own (it no longer relies on the repo root for TypeScript or the `@/` import paths), and `VISION_ACCESS_CODE` stops strangers spending the Anthropic key. |
| 24 | `a12f728` | Verify only when needed, price caps, catalog requests, no inspector tool in Trades | Verified bottles no longer offer a rescan. Asking prices are capped per market, and the field says the limit. Collectors can request a fragrance or wine that isn't in the catalog (a second Team review queue). Trades no longer ask the user to play hub inspector: they show each bottle's inspection status. |

Data updates from the team (not app changes): `319f547` data, `eea06b4`
catalog init, `8eb5ab0` trust scores, `ae4cfb3` full data, `5e6bd29` push
new data.
