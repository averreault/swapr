"use client";

import { readDistribution, readTagGroups, type DistributionFeature, type WeightedSetFeature } from "@qzips/core";
import { useMemo, useState } from "react";
import { axisExtras, itemSubtitle, labelFor, plugin, retailFacts, seasonExtras, trustGrade } from "@/lib/category";
import { dominantAccords, NoteChip } from "./Facts";
import { ChartInfo } from "./TradeParts";
import { catalog, compareEntries, entries } from "@/lib/engine";
import { SimilarityBars } from "./TradeInsight";
import { AccordRadar } from "./viz/AccordRadar";
import { ScentMap } from "./viz/ScentMap";
import { SeasonWheel } from "./viz/SeasonWheel";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;
const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name));

/**
 * Head-to-head comparison of any two catalog items, plus nearest neighbors.
 * Pick from the dropdowns or click dots on the map (fills A, then B).
 */
export function Compare() {
  // Default pair: a known designer scent and its budget clone.
  const [a, setA] = useState(() => entries.find((e) => e.name === "Sauvage Elixir")?.id ?? entries[0]!.id);
  const [b, setB] = useState(() => entries.find((e) => e.name === "Asad")?.id ?? entries[1]!.id);
  const [next, setNext] = useState<"a" | "b">("a");
  const A = catalog.get(a)!;
  const B = catalog.get(b)!;
  const sim = useMemo(() => compareEntries(A, B), [A, B]);

  const neighbors = useMemo(
    () =>
      entries
        .filter((e) => e.id !== a)
        .map((e) => ({ e, s: compareEntries(A, e).overall }))
        .sort((x, y) => y.s - x.s)
        .slice(0, 6),
    [A, a],
  );

  const pick = (id: string) => {
    if (next === "a") { if (id !== b) setA(id); setNext("b"); }
    else { if (id !== a) setB(id); setNext("a"); }
  };

  const selector = (value: string, set: (v: string) => void, color: string, label: string) => (
    <label className="row" style={{ gap: 8, flexWrap: "nowrap", minWidth: 0 }}>
      <span className="key" style={{ background: color, width: 12, height: 12 }} />
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)} style={{ minWidth: 0, width: "100%", maxWidth: 420 }}>
        {sorted.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.brand}</option>)}
      </select>
    </label>
  );

  const perUnit = (e: typeof A) => e.retailPrice / e.retailSize;
  const groups = plugin.features.find((f) => f.kind === "tags" && f.groups)?.key;

  return (
    <div className="stack">
      <section className="card">
        <div className="grid-2" style={{ alignItems: "end" }}>
          <div className="stack" style={{ gap: 8 }}>
            <div className="eyebrow">Compare two</div>
            {selector(a, setA, "var(--mine)", "First item")}
            {selector(b, setB, "var(--theirs)", "Second item")}
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="eyebrow">Overall similarity</div>
            <h1 className="tabular" style={{ fontSize: 44 }}>{Math.round(sim.overall * 100)}%</h1>
            <div className="subtle">
              {perUnit(B) < perUnit(A) * 0.6 && sim.overall > 0.7
                ? `${B.name} is a close, much cheaper alternative`
                : sim.overall > 0.75 ? "Very similar" : sim.overall > 0.55 ? "Related" : "Quite different"}
            </div>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-title"><h3>Map <ChartInfo k="map" /></h3><span className="subtle">Click a dot to set {next === "a" ? "the blue" : "the orange"} pick</span></div>
          <ScentMap mine={[a]} incoming={[b]} labelIds={[a, b]} territory={false} onSelect={pick} legend={{ mine: A.name, incoming: B.name }} />
        </section>
        <section className="card">
          <div className="card-title"><h3>Accords</h3></div>
          <AccordRadar
            {...axisExtras(radarSpec.key)}
            axes={radarSpec.vocabulary}
            labelFor={(x) => labelFor(radarSpec.key, x)}
            highlight={[...new Set([
              ...dominantAccords((A.features[radarSpec.key] ?? {}) as Record<string, number>, 2),
              ...dominantAccords((B.features[radarSpec.key] ?? {}) as Record<string, number>, 2),
            ])]}
            highlightLabel="Dominant accords of each"
            series={[
              { id: "a", label: A.name, color: "var(--mine)", values: (A.features[radarSpec.key] ?? {}) as Record<string, number>, area: true },
              { id: "b", label: B.name, color: "var(--theirs)", values: (B.features[radarSpec.key] ?? {}) as Record<string, number> },
            ]}
            normalize={false}
          />
        </section>
      </div>

      <div className="grid-3">
        <section className="card">
          <div className="card-title"><h3>{labelFor(wheelSpec.key)}</h3></div>
          <SeasonWheel
            categories={wheelSpec.categories}
            labelFor={(c) => labelFor(wheelSpec.key, c)}
            fill={readDistribution(A, wheelSpec)}
            fillLabel={A.name}
            outline={readDistribution(B, wheelSpec)}
            outlineLabel={B.name}
            {...seasonExtras()}
          />
        </section>
        <section className="card">
          <div className="card-title"><h3>Similarity by feature <ChartInfo k="breakdown" /></h3></div>
          <SimilarityBars byFeature={sim.byFeature} />
          <table className="data" style={{ marginTop: 14 }}>
            <thead><tr><th /><th>{A.name}</th><th>{B.name}</th></tr></thead>
            <tbody>
              <tr><td className="subtle">Retail</td><td className="tabular">${retailFacts(A).price} · {retailFacts(A).sizeMl} ml</td><td className="tabular">${retailFacts(B).price} · {retailFacts(B).sizeMl} ml</td></tr>
              <tr><td className="subtle">Per fl oz</td><td className="tabular">${retailFacts(A).perOz.toFixed(2)}</td><td className="tabular">${retailFacts(B).perOz.toFixed(2)}</td></tr>
              <tr><td className="subtle">Type</td><td>{itemSubtitle(A.meta)}</td><td>{itemSubtitle(B.meta)}</td></tr>
              <tr><td className="subtle">Rating</td><td className="tabular">{A.meta?.rating} ({A.dataPoints.toLocaleString()})</td><td className="tabular">{B.meta?.rating} ({B.dataPoints.toLocaleString()})</td></tr>
              <tr><td className="subtle">Brand trust</td><td>{trustGrade(A)?.grade ?? "—"}</td><td>{trustGrade(B)?.grade ?? "—"}</td></tr>
            </tbody>
          </table>
        </section>
        <section className="card">
          <div className="card-title"><h3>Most similar to {A.name}</h3></div>
          <table className="data">
            <tbody>
              {neighbors.map(({ e, s }) => (
                <tr key={e.id} onClick={() => setB(e.id)} style={{ cursor: "pointer" }}>
                  <td><b>{e.name}</b><div className="subtle">{e.brand}{perUnit(e) < perUnit(A) * 0.6 ? " · much cheaper" : ""}</div></td>
                  <td className="tabular" style={{ textAlign: "right" }}>{Math.round(s * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {groups && (
        <section className="card">
          <div className="card-title"><h3>{labelFor(groups)} side by side</h3><span className="subtle">Shared notes are marked <b>✓</b></span></div>
          <div style={{ overflowX: "auto" }}>
            <table className="data">
              <thead><tr><th /><th>{A.name}</th><th>{B.name}</th></tr></thead>
              <tbody>
                {(plugin.features.find((f) => f.key === groups) as { groups: readonly string[] }).groups.map((g) => {
                  const ga = readTagGroups(A, groups)[g] ?? [];
                  const gb = readTagGroups(B, groups)[g] ?? [];
                  const all = new Set([...Object.values(readTagGroups(A, groups)).flat()]);
                  const allB = new Set([...Object.values(readTagGroups(B, groups)).flat()]);
                  return (
                    <tr key={g}>
                      <td className="pyramid-label" style={{ verticalAlign: "top" }}>{g === "middle" ? "Heart" : g}</td>
                      <td><span className="note-chips">{ga.map((n) => <span key={n} className={allB.has(n) ? "shared-note" : undefined}><NoteChip note={n} />{allB.has(n) && <span className="shared-mark" aria-label="shared">✓</span>}</span>)}</span></td>
                      <td><span className="note-chips">{gb.map((n) => <span key={n} className={all.has(n) ? "shared-note" : undefined}><NoteChip note={n} />{all.has(n) && <span className="shared-mark" aria-label="shared">✓</span>}</span>)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
