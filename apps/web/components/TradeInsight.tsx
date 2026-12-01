"use client";

import { profileAfterTrade, type CollectionProfile, type DistributionFeature, type TradeProposal, type WeightedSetFeature } from "@qzips/core";
import { readDistribution } from "@qzips/core";
import { useMemo, useState } from "react";
import { axisExtras, labelFor, plugin } from "@/lib/category";
import { ChartInfo, FeatureInfo } from "./TradeParts";
import { catalog, profileOf, resolvedItemsOf, userName } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { AccordRadar } from "./viz/AccordRadar";
import { ScentMap } from "./viz/ScentMap";
import { SeasonWheel } from "./viz/SeasonWheel";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;

function normalized(v: Readonly<Record<string, number>>) {
  const max = Math.max(1e-6, ...Object.values(v));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x / max]));
}

/** Plain-language summary of how the trade changes the shelf. */
function explain(before: CollectionProfile, after: CollectionProfile): string[] {
  const out: string[] = [];
  const b = normalized(before.weightedSets[radarSpec.key] ?? {});
  const a = normalized(after.weightedSets[radarSpec.key] ?? {});
  const deltas = radarSpec.vocabulary.map((t) => ({ t, d: (a[t] ?? 0) - (b[t] ?? 0) })).sort((x, y) => y.d - x.d);
  const gains = deltas.filter((d) => d.d > 0.08).slice(0, 2).map((d) => labelFor(radarSpec.key, d.t));
  const losses = deltas.filter((d) => d.d < -0.08).slice(-2).map((d) => labelFor(radarSpec.key, d.t));
  if (gains.length) out.push(`Adds ${gains.join(" and ")} to your shelf`);
  if (losses.length) out.push(`Less ${losses.join(" and ")}`);
  const sb = before.distributions[wheelSpec.key] ?? {};
  const sa = after.distributions[wheelSpec.key] ?? {};
  const best = wheelSpec.categories.map((c) => ({ c, d: (sa[c] ?? 0) - (sb[c] ?? 0) })).sort((x, y) => y.d - x.d)[0];
  if (best && best.d > 0.02) {
    const wasGap = (before.gaps[wheelSpec.key] ?? []).some((g) => g.category === best.c);
    out.push(`${wasGap ? "Fills your" : "More"} ${labelFor(wheelSpec.key, best.c).toLowerCase()} ${wasGap ? "gap" : "coverage"} (+${Math.round(best.d * 100)} pts)`);
  }
  if (!out.length) out.push("A close swap: your shelf stays much the same");
  return out;
}

/**
 * Why this trade: plain-language summary, then charts. `collapsible` shows
 * only the summary until the user asks for the charts.
 */
export function TradeInsight({ proposal: p, viewerId, collapsible = false }: { proposal: TradeProposal; viewerId: string; collapsible?: boolean }) {
  const [open, setOpen] = useState(!collapsible);
  const { inventoryVersion } = useStore();
  const items = useMemo(() => resolvedItemsOf(viewerId), [viewerId, inventoryVersion]);
  const before = useMemo(() => profileOf(viewerId), [viewerId, inventoryVersion]);
  const after = useMemo(() => profileAfterTrade(plugin, items, p.me.gives, p.them.gives), [items, p]);
  const incoming = p.them.gives.entry;
  const lines = explain(before, after);
  const nearest = p.me.receivesScores.nearest;
  const nearestEntry = nearest ? catalog.get(nearest.catalogId) : undefined;

  return (
    <div className="stack">
      <section className="card">
        <div className="card-title">
          <div>
            <div className="eyebrow">Why this trade</div>
            <h2>{p.me.gives.entry.name} → {incoming.name}</h2>
          </div>
          {collapsible && (
            <button className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? "Hide charts" : "Show full breakdown"}
            </button>
          )}
        </div>
        <ul style={{ margin: "0 0 12px", paddingLeft: 18 }}>
          {lines.map((l) => <li key={l}>{l}</li>)}
          <li className="muted">
            Trade compatibility for {userName(p.them.userId)}: {Math.round(p.them.compatibility.score * 100)}% (preference {Math.round(p.them.compatibility.preference * 100)}, value {Math.round(p.them.compatibility.value * 100)}, discovery {Math.round(p.them.compatibility.discovery * 100)})
          </li>
        </ul>
        {open && (
          <>
            <div className="row subtle" style={{ gap: 6, marginBottom: 4 }}>How to read the map <ChartInfo k="map" /></div>
            <ScentMap mine={items.map((r) => r.entry.id)} leaving={p.me.gives.entry.id} incoming={[incoming.id]} />
          </>
        )}
      </section>
      {open && <>

      <div className="grid-2">
        <section className="card">
          <div className="card-title"><h3>Accord profile</h3></div>
          <AccordRadar
            {...axisExtras(radarSpec.key)}
            axes={radarSpec.vocabulary}
            labelFor={(a) => labelFor(radarSpec.key, a)}
            series={[
              { id: "now", label: "Your shelf now", color: "var(--mine)", values: before.weightedSets[radarSpec.key] ?? {}, area: true },
              { id: "in", label: incoming.name, color: "var(--theirs)", values: (incoming.features[radarSpec.key] ?? {}) as Record<string, number> },
              { id: "after", label: "After trade", color: "var(--after)", values: after.weightedSets[radarSpec.key] ?? {} },
            ]}
          />
        </section>
        <section className="card">
          <div className="card-title"><h3>{labelFor(wheelSpec.key)} coverage <ChartInfo k="seasons" /></h3></div>
          <SeasonWheel
            categories={wheelSpec.categories}
            labelFor={(c) => labelFor(wheelSpec.key, c)}
            mine={before.distributions[wheelSpec.key] ?? {}}
            theirs={readDistribution(incoming, wheelSpec)}
            after={after.distributions[wheelSpec.key]}
            gaps={(before.gaps[wheelSpec.key] ?? []).map((g) => g.category)}
            theirsLabel={incoming.name}
          />
        </section>
      </div>

      <section className="card">
        <div className="card-title">
          <div>
            <h3>Compared with your overall taste <ChartInfo k="breakdown" /></h3>
            <div className="subtle">Every bottle you own, weighted by how much you love it{nearestEntry ? ` · closest single bottle: ${nearestEntry.name} (${Math.round(nearest!.similarity.overall * 100)}%)` : ""}</div>
          </div>
          <span className="subtle tabular">{Math.round(p.me.receivesScores.similarity.overall * 100)}% overall</span>
        </div>
        <SimilarityBars byFeature={p.me.receivesScores.similarity.byFeature} />
      </section>
      </>}
    </div>
  );
}

export function SimilarityBars({ byFeature }: { byFeature: Record<string, number> }) {
  return (
    <table className="data">
      <tbody>
        {plugin.features.map((f) => (
          <tr key={f.key}>
            <td style={{ width: 150 }}>{f.label} <FeatureInfo k={f.key} /></td>
            <td>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round((byFeature[f.key] ?? 0) * 100)}%` }} /></div>
            </td>
            <td className="tabular" style={{ width: 48, textAlign: "right" }}>{Math.round((byFeature[f.key] ?? 0) * 100)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
