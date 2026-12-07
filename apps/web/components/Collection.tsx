"use client";

import { type CatalogEntry, type DistributionFeature, type WeightedSetFeature } from "@qzips/core";
import Link from "next/link";
import { useMemo, useState } from "react";
import { amountText, axisExtras, labelFor, plugin, wheel, wheelExtras, words } from "@/lib/category";
import { BrandLine, CategoryFacts, dominantAccords, entryMainSeasonDist, MainSeasonBadge, NotePyramid, RatingLine, BuyNew } from "./Facts";
import { ChartInfo } from "./TradeParts";
import { availableFrom, bestProposalForTheirItem, discoverFor, profileOf, resolvedItemsOf, tasteSummary, userName, valuationOf } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { AccordRadar } from "./viz/AccordRadar";
import { ScentMap } from "./viz/ScentMap";
import { SeasonWheel } from "./viz/SeasonWheel";
import { ShelfEditor } from "./ShelfEditor";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;

export function Collection() {
  const { viewerId, inventoryVersion } = useStore();
  const [openRec, setOpenRec] = useState<string | null>(null);
  const items = useMemo(() => resolvedItemsOf(viewerId), [viewerId, inventoryVersion]);
  const profile = useMemo(() => profileOf(viewerId), [viewerId, inventoryVersion]);
  // "Round out your shelf / cellar" is the Balanced goal: keep fit, add diversity.
  // Ones you can actually get (someone has them up for trade) come first.
  const recs = useMemo(
    () =>
      discoverFor(viewerId, "balanced", 8)
        .map((r) => ({ ...r, listed: availableFrom(r.entry.id, viewerId).length > 0 }))
        .sort((a, b) => Number(b.listed) - Number(a.listed))
        .slice(0, 5),
    [viewerId, inventoryVersion],
  );
  const vals = items.map((r) => valuationOf(r.item));
  const total = vals.reduce((a, v) => ({ est: a.est + v.estimate, lo: a.lo + v.low, hi: a.hi + v.high }), { est: 0, lo: 0, hi: 0 });
  const gaps = [
    ...(profile.gaps[wheelSpec.key] ?? []).map((g) => plugin.describeGap?.(wheelSpec.key, labelFor(wheelSpec.key, g.category).toLowerCase())),
  ].filter(Boolean);
  const accords = profile.weightedSets[radarSpec.key] ?? {};
  const topAccords = [...radarSpec.vocabulary].sort((a, b) => (accords[b] ?? 0) - (accords[a] ?? 0)).slice(0, 3);
  const missing = [...radarSpec.vocabulary].sort((a, b) => (accords[a] ?? 0) - (accords[b] ?? 0)).slice(0, 3);

  return (
    <div className="stack">
      <section className="card">
        <div className="grid-3">
          <div><div className="eyebrow">{userName(viewerId)}'s {words.shelf}</div><h1 className="tabular">{items.length} {plugin.viz.itemNounPlural}</h1></div>
          <div><div className="eyebrow">Estimated value</div><h1 className="tabular">${Math.round(total.est)}</h1><div className="subtle tabular">${Math.round(total.lo)}–${Math.round(total.hi)}</div></div>
          {items.length ? (
            <div><div className="eyebrow">Your style</div><h2 style={{ marginTop: 4 }}>{topAccords.map((t) => labelFor(radarSpec.key, t)).join(" · ")}</h2>
              <div className="subtle">Rarely: {missing.map((t) => labelFor(radarSpec.key, t)).join(", ")}{gaps.length ? ` · ${gaps.join(", ")}` : ""}</div></div>
          ) : (
            <div><div className="eyebrow">Your style</div><h2 style={{ marginTop: 4 }} className="muted">Not yet</h2><div className="subtle">Scan a {plugin.viz.itemNoun} below to start your {words.shelf}.</div></div>
          )}
        </div>
      </section>

      <ShelfEditor items={items} vals={vals} />

      <div className="grid-2">
        <section className="card">
          <div className="card-title"><h3>Where your {words.shelf} sits <ChartInfo k="map" /></h3><span className="subtle">Green: {plugin.viz.itemNounPlural} that would round it out</span></div>
          <ScentMap mine={items.map((r) => r.entry.id)} incoming={recs.map((r) => r.entry.id)} labelIds={recs.slice(0, 3).map((r) => r.entry.id)} />
        </section>
        <div className="stack">
          <section className="card">
            <div className="card-title"><h3>{labelFor(radarSpec.key).replace(/s$/, "")} profile</h3></div>
            <AccordRadar
              {...axisExtras(radarSpec.key)}
              axes={radarSpec.vocabulary}
              labelFor={(a) => labelFor(radarSpec.key, a)}
              highlight={dominantAccords(accords)}
              highlightLabel={`Your dominant ${words.radar}`}
              series={[{ id: "now", label: `Your ${words.shelf}`, color: "var(--mine)", values: accords, area: true }]}
            />
          </section>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-title"><h3>{labelFor(wheelSpec.key)} coverage <ChartInfo k="seasons" /></h3></div>
          <div className="bottle-seasons">
            <MainSeasonBadge dist={profile.distributions[wheelSpec.key] ?? {}} prefix={wheel.shelfPrefix} />
            <SeasonWheel
              categories={wheelSpec.categories}
              labelFor={(c) => labelFor(wheelSpec.key, c)}
              fill={profile.distributions[wheelSpec.key] ?? {}}
              fillLabel={`Your ${words.shelf}`}
              gaps={(profile.gaps[wheelSpec.key] ?? []).map((g) => g.category)}
              {...wheelExtras()}
            />
          </div>
        </section>
        <section className="card">
          <div className="card-title"><h3>To round out your {words.shelf}</h3><Link href="/compare" className="subtle">Compare →</Link></div>
          <div className="subtle" style={{ marginBottom: 8 }}>Tap a suggestion to see who has it up for trade.</div>
          <div className="rec-list">
            {recs.map(({ entry, scores }) => {
              const from = availableFrom(entry.id, viewerId);
              const open = openRec === entry.id;
              return (
                <div key={entry.id} className={`rec${open ? " open" : ""}`}>
                  <button className="rec-head" aria-expanded={open} onClick={() => setOpenRec(open ? null : entry.id)}>
                    <span style={{ minWidth: 0 }}>
                      <b>{entry.name}</b>
                      <span className="subtle"> · {entry.brand}</span>
                      <div className="subtle">
                        {scores.gapFill > 0.25 ? "Fills a gap" : scores.novelty > 0.5 ? "New direction" : "Close to your taste"} · Similarity {Math.round(scores.similarity.overall * 100)} · Something new you'll like {Math.round(scores.serendipity * 100)}
                      </div>
                    </span>
                    <span className={`pill ${from.length ? "open" : ""}`}>{from.length ? `${from.length} up for trade` : "Not listed"}</span>
                  </button>
                  {open && <RecOwners entry={entry} owners={from} viewerId={viewerId} />}
                </div>
              );
            })}
          </div>
        </section>
      </div>

    </div>
  );
}

/** Collectors who have a suggested bottle up for trade, with a Like button each. */
function RecOwners({ entry, owners, viewerId }: { entry: CatalogEntry; owners: ReturnType<typeof availableFrom>; viewerId: string }) {
  const { mode, swipe, swiped, setNotice } = useStore();
  return (
    <div className="rec-body">
      <div>
        <BrandLine entry={entry} />
        <RatingLine entry={entry} />
      </div>
      <CategoryFacts entry={entry} />
      <NotePyramid entry={entry} compact />
      <BuyNew entry={entry} />
      <div><MainSeasonBadge dist={entryMainSeasonDist(entry)} /></div>
      {owners.length === 0 ? (
        <p className="subtle" style={{ marginBottom: 0 }}>Nobody has this one up for trade right now.</p>
      ) : (
        <div className="owner-list">
          {owners.map(({ userId, item }) => {
            const p = bestProposalForTheirItem(viewerId, item.id, mode);
            const liked = p ? swiped.has(p.key) : false;
            const v = valuationOf(item);
            return (
              <div key={item.id} className="owner-row">
                <span style={{ minWidth: 0 }}>
                  <b>{userName(userId)}</b>
                  <div className="subtle">{tasteSummary(userId)}</div>
                  <div className="subtle tabular">{amountText(item)} · ≈ ${Math.round(v.estimate)}{p ? ` · for your ${p.me.gives.entry.name}` : ""}</div>
                </span>
                {p ? (
                  <button
                    className="btn btn-like btn-sm"
                    disabled={liked}
                    onClick={() => {
                      const r = swipe(p, "yes", "bottle");
                      if (r === "matched") setNotice(`${userName(userId)} already liked this trade too: it's a match. Negotiate in Trades.`);
                      else if (r === "pending") setNotice(`You liked ${userName(userId)}'s ${entry.name}. If they accept, you'll negotiate in Trades.`);
                    }}
                  >
                    {liked ? "Liked ✓" : `♡ Like ${plugin.viz.itemNoun}`}
                  </button>
                ) : (
                  <span className="subtle" title="None of your bottles work as a trade for theirs yet">No match yet</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
