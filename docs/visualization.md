# Visualization concepts for comparing products

Scent can't be shown on a screen directly. So each view answers one question
a collector asks before trading, using data the discovery algorithm already
computes.

| Question | View | Driven by |
|---|---|---|
| "Is this my kind of thing?" | **Trade card** headline score, chosen by mode | Similarity to overall taste (Familiar), "Something new you'll like" (Discovery), both (Balanced) |
| "Where does it sit relative to everything I own?" | **Scent map** | PCA of feature vectors |
| "Does it fill a hole or duplicate what I have?" | **Accord radar** (now / incoming / after) | profile and `profileAfterTrade` |
| "When would I actually wear it?" | **Season wheel** | distribution features, gaps |
| "Is the trade fair?" | **Value scale** | valuation ranges, suggested cash |
| "Is the bottle what they say?" | **Fill gauge** with tolerance band | fill and `fillUncertainty` |
| "What will it smell like *to me*?" | **Note diff** (new to you vs. already own) | tag overlap with your shelf |

## Design decisions

- **One color language.** Blue is always *you* (your shelf, what you give).
  Green is always *what a trade adds* (the incoming bottle). Nothing is drawn
  in red for what you give up. Seasons have their own colors and icons: green
  sprout = spring, yellow sun = summer, orange leaf = fall, light-blue
  snowflake = winter. Notes are color-coded by ingredient (cherry red, mango
  orange, vetiver earthy green) and grouped Top / Heart / Base.
- **Dominant accords are called out** with a bold golden label on every
  accord radar (the bottle's top three on scorecards, your shelf's on My shelf,
  both picks' on Compare).
- **No internal scores in the UI.** Trade compatibility and its Preference /
  Value / Discovery parts drive ranking but aren't shown to customers.
  There are three series at most, validated for color-vision deficiency on
  both light and dark surfaces. Each chart also has a legend and a direct
  label, so nothing depends on color alone.
- **The trade arrow.** On the map, an arrow runs from what you give to what
  you get. A short arrow means a lateral swap; a long one means a change of
  style. It's the quickest read on novelty.
- **Taste territory.** Soft halos around your bottles show where your taste
  lives. Orange dots outside them are *serendipity*: liked but unexpected.
- **Labeled axes.** PCA axes are linear, so the map edges say what direction
  means (e.g. *Summer · Musky ← → Gourmand · Winter*), not abstract
  "dimension 1".
- **Radar shapes are normalized.** A collection average is always flatter
  than a single bottle, so each series is scaled to its own peak and the
  shapes compare. Compare mode turns this off so absolute intensity shows.
- **Wheel uses area, not radius.** Wedge radius is √share, so area reads
  correctly. Gap seasons are flagged in text ("gap"), not only by color.
- **Explanations in words.** The panel opens with sentences generated from
  the deltas, such as "Adds Woody and Citrus · Fills your summer gap (+3
  pts)". The charts back them up.
- **Hover everywhere.** Every chart has tooltips, and the map is clickable in
  Compare.

## Ideas not built yet (worth testing with users)

1. **Note pyramid stack.** Top, heart and base drawn as three stacked bands
   that fade over a "wear timeline" (0 min → 8 h), so you can see how two
   scents diverge as they dry down.
2. **Shelf strip.** A horizontal row of bottle silhouettes filled to their
   level and tinted by dominant accord, with the incoming bottle slotting
   into place. It works as a feed thumbnail.
3. **Three-way trade loops.** On the map, draw A→B→C→A cycles when no direct
   mutual match exists. This answers the deck's liquidity question.
4. **Clone finder.** "93% like Aventus at 1/12 the price per ml" already
   comes out of Compare. Promote it to a badge on cards.
5. **Occasion mode** (the plan's bonus feature). Filter the map by occasion
   or weather and light up the best bottle on your shelf for today.
6. **Confidence shading.** Fade map dots and radar fills by data grade, so
   sparse niche entries look less certain than they are crisp.

## Decided

- Similarity means closeness to your **overall taste**, not to one bottle.
- Serendipity is shown as **"Something new you'll like"**.
- Three modes (Familiar / Balanced / Discovery) let users choose between
  something old and something new. The mode picks the card's headline score.

## Open questions

- How much of the valuation math do traders want to see? The scale shows the
  ranges; comps could open on tap.
- Deferred to the next round: which unbuilt idea to build first.
