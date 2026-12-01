"use client";

import { profileAfterTrade, readTags, type CollectionProfile, type TradeProposal, type WeightedSetFeature } from "@qzips/core";
import { useMemo } from "react";
import { labelFor, plugin, trustGrade, wheelSpec } from "@/lib/category";
import { profileOf, resolvedItemsOf } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { FeatureInfo } from "./TradeParts";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const money = (v: number) => `$${Math.round(Math.abs(v))}`;

function normalized(v: Readonly<Record<string, number>>) {
  const max = Math.max(1e-6, ...Object.values(v));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x / max]));
}

/**
 * The bottle's pros for this viewer, in plain language. Only positives: what
 * it adds, gaps it fills, fit, reputation, condition and value.
 */
function pros(p: TradeProposal, before: CollectionProfile, after: CollectionProfile, viewerId: string): string[] {
  const out: string[] = [];
  const entry = p.them.gives.entry;
  const s = p.me.receivesScores;

  const b = normalized(before.weightedSets[radarSpec.key] ?? {});
  const a = normalized(after.weightedSets[radarSpec.key] ?? {});
  const gains = radarSpec.vocabulary
    .map((t) => ({ t, d: (a[t] ?? 0) - (b[t] ?? 0) }))
    .filter((d) => d.d > 0.08)
    .sort((x, y) => y.d - x.d)
    .slice(0, 2)
    .map((d) => labelFor(radarSpec.key, d.t));
  if (gains.length) out.push(`Adds more ${gains.join(" and ")} to your shelf`);

  const sb = before.distributions[wheelSpec.key] ?? {};
  const sa = after.distributions[wheelSpec.key] ?? {};
  const best = wheelSpec.categories.map((c) => ({ c, d: (sa[c] ?? 0) - (sb[c] ?? 0) })).sort((x, y) => y.d - x.d)[0];
  if (best && best.d > 0.02) {
    const wasGap = (before.gaps[wheelSpec.key] ?? []).some((g) => g.category === best.c);
    out.push(wasGap ? `Fills your ${labelFor(wheelSpec.key, best.c).toLowerCase()} gap` : `More options for ${labelFor(wheelSpec.key, best.c).toLowerCase()}`);
  }

  if (s.similarity.overall >= 0.7) out.push(`Close to your overall taste (${Math.round(s.similarity.overall * 100)}% similar)`);
  else if (s.serendipity >= 0.45) out.push("Something new you'll likely enjoy");

  const rating = Number(entry.meta?.rating);
  if (rating >= 4.0) out.push(`Well rated: ${rating.toFixed(1)}★ from ${entry.dataPoints.toLocaleString()} ratings`);

  const trust = trustGrade(entry);
  if (trust && (trust.grade === "A" || trust.grade === "B")) out.push(`Trusted brand (trust ${trust.grade})`);

  const fill = p.them.gives.item.fill;
  if (fill >= 0.75) out.push(`Mostly full: about ${Math.round(fill * 100)}% left`);

  if (p.suggestedCash < 0) out.push(`They add ${money(p.suggestedCash)} to even it out`);
  else if (p.suggestedCash === 0) out.push("An even swap, no cash needed");

  const key = plugin.viz.tagFeature;
  if (key) {
    const owned = new Set(resolvedItemsOf(viewerId).filter((r) => r.item.id !== p.me.gives.item.id).flatMap((r) => readTags(r.entry, key)));
    const fresh = [...new Set(readTags(entry, key))].filter((n) => !owned.has(n));
    if (fresh.length >= 3) out.push(`${fresh.length} notes you don't have yet, like ${fresh.slice(0, 2).join(" and ")}`);
  }

  return out.slice(0, 6);
}

/** Why this trade: the bottle's pros, each with a plus. */
export function TradeInsight({ proposal: p, viewerId }: { proposal: TradeProposal; viewerId: string }) {
  const { inventoryVersion } = useStore();
  const items = useMemo(() => resolvedItemsOf(viewerId), [viewerId, inventoryVersion]);
  const before = useMemo(() => profileOf(viewerId), [viewerId, inventoryVersion]);
  const after = useMemo(() => profileAfterTrade(plugin, items, p.me.gives, p.them.gives), [items, p]);
  const list = pros(p, before, after, viewerId);

  return (
    <section className="card">
      <div className="eyebrow">Why this trade</div>
      <h2 style={{ marginBottom: 10 }}>{p.me.gives.entry.name} → {p.them.gives.entry.name}</h2>
      <ul className="pros">
        {list.map((l) => (
          <li key={l}>
            <span className="pro-icon" aria-hidden>+</span>
            <span>{l}</span>
          </li>
        ))}
      </ul>
    </section>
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
