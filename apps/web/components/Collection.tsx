"use client";

import { readDistribution, type DistributionFeature, type WeightedSetFeature } from "@qzips/core";
import Link from "next/link";
import { useMemo } from "react";
import { axisExtras, CategoryIcon, itemSubtitle, labelFor, plugin } from "@/lib/category";
import { ChartInfo } from "./TradeParts";
import { availableFrom, discoverFor, profileOf, resolvedItemsOf, userName, valuationOf } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { AccordRadar } from "./viz/AccordRadar";
import { ScentMap } from "./viz/ScentMap";
import { SeasonWheel } from "./viz/SeasonWheel";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;
const STATUS_LABEL = { "want-to-trade": "Want to trade", "open-to-trade": "Open to trade", keep: "Keeping" } as const;

export function Collection() {
  const { viewerId } = useStore();
  const items = useMemo(() => resolvedItemsOf(viewerId), [viewerId]);
  const profile = useMemo(() => profileOf(viewerId), [viewerId]);
  // "Round out your shelf" is the Balanced goal: keep fit, add diversity.
  const recs = useMemo(() => discoverFor(viewerId, "balanced", 5), [viewerId]);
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
          <div><div className="eyebrow">{userName(viewerId)}'s shelf</div><h1 className="tabular">{items.length} {plugin.viz.itemNounPlural}</h1></div>
          <div><div className="eyebrow">Estimated value</div><h1 className="tabular">${Math.round(total.est)}</h1><div className="subtle tabular">${Math.round(total.lo)}–${Math.round(total.hi)}</div></div>
          <div><div className="eyebrow">Your style</div><h2 style={{ marginTop: 4 }} className="style-line">{topAccords.map((t, i) => (
              <span key={t}>{i > 0 && " · "}<CategoryIcon featureKey={radarSpec.key} category={t} size={22} /> {labelFor(radarSpec.key, t)}</span>
            ))}</h2>
            <div className="subtle">Rarely: {missing.map((t) => labelFor(radarSpec.key, t)).join(", ")}{gaps.length ? ` · ${gaps.join(", ")}` : ""}</div></div>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-title"><h3>Where your shelf sits <ChartInfo k="map" /></h3><span className="subtle">Orange: bottles that would round it out</span></div>
          <ScentMap mine={items.map((r) => r.entry.id)} incoming={recs.map((r) => r.entry.id)} labelIds={recs.slice(0, 3).map((r) => r.entry.id)} />
        </section>
        <div className="stack">
          <section className="card">
            <div className="card-title"><h3>Accord profile <ChartInfo k="accords" /></h3></div>
            <AccordRadar {...axisExtras(radarSpec.key)} axes={radarSpec.vocabulary} labelFor={(a) => labelFor(radarSpec.key, a)} series={[{ id: "now", label: "Your shelf", color: "var(--mine)", values: accords, area: true }]} />
          </section>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-title"><h3>{labelFor(wheelSpec.key)} coverage <ChartInfo k="seasons" /></h3></div>
          <SeasonWheel
            categories={wheelSpec.categories}
            labelFor={(c) => labelFor(wheelSpec.key, c)}
            mine={profile.distributions[wheelSpec.key] ?? {}}
            theirs={recs[0] ? readDistribution(recs[0].entry, wheelSpec) : undefined}
            theirsLabel={recs[0] ? `Top pick: ${recs[0].entry.name}` : undefined}
            gaps={(profile.gaps[wheelSpec.key] ?? []).map((g) => g.category)}
          />
        </section>
        <section className="card">
          <div className="card-title"><h3>To round out your shelf</h3><Link href="/compare" className="subtle">Compare →</Link></div>
          <table className="data">
            <tbody>
              {recs.map(({ entry, scores }) => {
                const from = availableFrom(entry.id, viewerId);
                return (
                  <tr key={entry.id}>
                    <td><b>{entry.name}</b><div className="subtle">{entry.brand}</div></td>
                    <td className="subtle">
                      {scores.gapFill > 0.25 ? "Fills a gap" : scores.novelty > 0.5 ? "New direction" : "Close to your taste"}
                      <div>Similarity {Math.round(scores.similarity.overall * 100)} · Something new you'll like {Math.round(scores.serendipity * 100)} · Data {scores.certaintyGrade}</div>
                    </td>
                    <td className="subtle" style={{ textAlign: "right" }}>
                      {from.length ? <span className="pill open">{from.length} up for trade</span> : <span className="pill">Not listed</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      <section className="card">
        <div className="card-title"><h3>Your {plugin.viz.itemNounPlural}</h3><span className="subtle">Values: resale comps × fill, with margin of error</span></div>
        <div style={{ overflowX: "auto" }}>
          <table className="data">
            <thead><tr><th>{plugin.viz.itemNoun}</th><th>Fill</th><th>Love it</th><th>Estimated value</th><th>Your price</th><th>Status</th></tr></thead>
            <tbody>
              {items.map((r, i) => {
                const v = vals[i]!;
                return (
                  <tr key={r.item.id}>
                    <td><b>{r.entry.name}</b><div className="subtle">{r.entry.brand} · {itemSubtitle(r.entry.meta)}</div></td>
                    <td className="tabular">{Math.round(r.item.fill * 100)}% of {r.item.size} {plugin.valuation.unit}</td>
                    <td aria-label={`${r.item.rating ?? 3} of 5`}>{"★".repeat(r.item.rating ?? 3)}<span className="subtle">{"★".repeat(5 - (r.item.rating ?? 3))}</span></td>
                    <td className="tabular">${Math.round(v.estimate)} <span className="subtle">(${Math.round(v.low)}–${Math.round(v.high)}, {v.basis === "comps" ? `${v.compCount} comps` : "retail-based"})</span></td>
                    <td className="tabular">{v.ownerPrice ? <>${v.ownerPrice.value} <span className="subtle">{v.ownerPrice.position === "within" ? "in range" : v.ownerPrice.position}</span></> : <span className="subtle">—</span>}</td>
                    <td><span className={`pill ${r.item.availability === "want-to-trade" ? "want" : r.item.availability === "open-to-trade" ? "open" : ""}`}>{STATUS_LABEL[r.item.availability]}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
