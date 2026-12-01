"use client";

import { readDistribution, type DistributionFeature, type TradeProposal, type WeightedSetFeature } from "@qzips/core";
import { useState, type MouseEvent, type ReactNode } from "react";
import { axisExtras, CategoryChip, itemSubtitle, labelFor, plugin } from "@/lib/category";
import { profileOf, userName } from "@/lib/engine";
import { BottleArt } from "./BottleArt";
import { ScoreInfo, scoreChips, Swatch, topTags } from "./TradeParts";
import { AccordRadar } from "./viz/AccordRadar";
import { SeasonWheel } from "./viz/SeasonWheel";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const wheelSpec = plugin.features.find((f) => f.key === plugin.viz.wheelFeatures[0]) as DistributionFeature;
const money = (v: number) => `$${Math.round(v)}`;

interface Props {
  proposal: TradeProposal;
  viewerId: string;
  /** "incoming": they liked your bottle. "sent": you liked theirs. */
  direction: "incoming" | "sent";
  actions?: ReactNode;
}

/**
 * Hinge-style like card. Front: the bottle you'd get, its name and who liked
 * you. Click (or Enter/Space) flips it to the data: lead scores for the
 * current mode, accord radar against your shelf, season wheel and the value
 * balance.
 */
export function LikeCard({ proposal: p, viewerId, direction, actions }: Props) {
  const [flipped, setFlipped] = useState(false);
  const incoming = p.them.gives;
  const { lead } = scoreChips(p);
  const profile = profileOf(viewerId);
  const flip = () => setFlipped((f) => !f);
  // Clicking empty space on the back flips it too; charts and buttons don't.
  const backClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, .viz")) return;
    flip();
  };
  const cash = p.suggestedCash;

  return (
    <div className={`flip${flipped ? " flipped" : ""}`}>
      <div className="flip-inner">
        {/* ---------- front ---------- */}
        <button
          type="button"
          className="face front card"
          onClick={flip}
          inert={flipped}
          aria-label={`${incoming.entry.name} by ${incoming.entry.brand}, from ${userName(p.them.userId)}. Show the data.`}
        >
          <Swatch entry={incoming.entry}>
            <span className="owner">
              {direction === "incoming" ? `♥ ${userName(p.them.userId)} liked you` : `You liked · ${userName(p.them.userId)}`}
            </span>
            <div className="art"><BottleArt entry={incoming.entry} fill={incoming.item.fill} size={190} /></div>
          </Swatch>
          <div className="front-body">
            <div className="eyebrow">{incoming.entry.brand}</div>
            <h2>{incoming.entry.name}</h2>
            <div className="subtle">{itemSubtitle(incoming.entry.meta)} · {Math.round(incoming.item.fill * 100)}% of {incoming.item.size} {plugin.valuation.unit}</div>
            <div className="row" style={{ marginTop: 10, justifyContent: "space-between" }}>
              <span className="muted" style={{ fontSize: 13 }}>
                {direction === "incoming" ? "Wants" : "For"} your <b style={{ color: "var(--ink)" }}>{p.me.gives.entry.name}</b>
              </span>
              <span className="pill open tabular">{lead[0]!.value}% {lead[0]!.key === "similarity" ? "similar" : "new for you"}</span>
            </div>
            <div className="note-chips" style={{ marginTop: 12 }}>
              {topTags(incoming.entry).map((t) => (
                <CategoryChip key={t} featureKey={radarSpec.key} category={t} />
              ))}
            </div>
            <div className="flip-hint">Tap to see the data ↻</div>
          </div>
        </button>

        {/* ---------- back ---------- */}
        <div className="face back card" inert={!flipped} onClick={backClick}>
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">{userName(p.them.userId)}'s {incoming.entry.name}</div>
              <div className="subtle">for your {p.me.gives.entry.name}</div>
            </div>
            <button className="btn icon" onClick={flip} aria-label="Show the bottle">↻</button>
          </div>

          <div className="lead-scores" style={{ gridTemplateColumns: `repeat(${lead.length}, 1fr)` }}>
            {lead.map((c) => (
              <div className="lead-score compact" key={c.key}>
                <b className="tabular">{c.value}<small>%</small></b>
                <span>{c.label}</span>
                <ScoreInfo k={c.key} />
              </div>
            ))}
          </div>

          <AccordRadar
            compact
            {...axisExtras(radarSpec.key)}
            axes={radarSpec.vocabulary}
            labelFor={(a) => labelFor(radarSpec.key, a)}
            series={[
              { id: "now", label: "Your shelf", color: "var(--mine)", values: profile.weightedSets[radarSpec.key] ?? {}, area: true },
              { id: "in", label: incoming.entry.name, color: "var(--theirs)", values: (incoming.entry.features[radarSpec.key] ?? {}) as Record<string, number> },
            ]}
          />

          <div className="back-row">
            <div style={{ width: "50%" }}>
              <SeasonWheel
                compact
                categories={wheelSpec.categories}
                labelFor={(c) => labelFor(wheelSpec.key, c)}
                mine={profile.distributions[wheelSpec.key] ?? {}}
                theirs={readDistribution(incoming.entry, wheelSpec)}
                gaps={(profile.gaps[wheelSpec.key] ?? []).map((g) => g.category)}
                mineLabel="You"
                theirsLabel="This"
              />
              <div className="subtle wheel-key">
                <span><span className="key" style={{ background: "var(--mine)" }} />you</span>
                <span><span className="key" style={{ background: "var(--theirs-wash)", outline: "1.5px solid var(--theirs)" }} />this</span>
              </div>
            </div>
            <div className="value-mini">

              <div className="subtle">You give</div>
              <b className="tabular">{money(p.me.givesValue.estimate)}</b>
              <div className="subtle" style={{ marginTop: 6 }}>You get</div>
              <b className="tabular">{money(p.them.givesValue.estimate)}</b>
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>
                {cash === 0 ? "Even trade" : cash > 0 ? `You add ${money(cash)}` : `They add ${money(-cash)}`}
              </div>
              <div className="subtle">Data {p.me.receivesScores.certaintyGrade}</div>
            </div>
          </div>

          {actions && <div className="row like-actions">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
