"use client";

import {
  buildProfile,
  commission,
  type Compatibility,
  type ResolvedItem,
  type TradeProposal,
  type Valuation,
  type WeightedSetFeature,
} from "@qzips/core";
import { useState, type MouseEvent } from "react";
import { axisExtras, itemSubtitle, labelFor, plugin } from "@/lib/category";
import { resolvedItemsOf, userName } from "@/lib/engine";
import { BottleArt } from "./BottleArt";
import { CompatBars, NoteDiff, ScoreInfo, Swatch, topTags } from "./TradeParts";
import { AccordRadar } from "./viz/AccordRadar";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;
const { unit } = plugin.valuation;
const money = (v: number) => `$${Math.round(Math.abs(v))}`;
const pct = (x: number) => Math.round(x * 100);

interface Props {
  proposal: TradeProposal;
  viewerId: string;
  onDecide: (d: "yes" | "no") => void;
}

/**
 * The trade as two cards: what you give on the left, what you get on the
 * right, the deal in between. Flip a card to see how that bottle scores for
 * the person who would receive it: their bottle shows your stats, yours
 * shows theirs.
 */
export function TradePair({ proposal: p, viewerId, onDecide }: Props) {
  const other = p.them.userId;
  const cash = p.suggestedCash; // + = you add cash
  const fee = commission(Math.max(p.me.givesValue.estimate, p.them.givesValue.estimate), plugin.commission);
  const outOfPocket = Math.max(0, cash) + fee;
  const myRating = p.me.gives.item.rating;

  return (
    <section className="pair" aria-label={`Proposed trade: your ${p.me.gives.entry.name} for ${userName(other)}'s ${p.them.gives.entry.name}`}>
      <div className="pair-cards">
        <BottleFlipCard
          side="give"
          label="You give"
          item={p.me.gives}
          value={p.me.givesValue}
          note={myRating ? `You rate it ${"★".repeat(myRating)}${"☆".repeat(5 - myRating)}` : undefined}
          receiverId={other}
          receiverName={userName(other)}
          compat={p.them.compatibility}
          excludeItemId={p.them.gives.item.id}
        />

        <div className="deal">
          <div className="deal-score">
            <b className="tabular">{pct(p.me.compatibility.score)}<small>%</small></b>
            <span>match for you <ScoreInfo k="compat" /></span>
          </div>
          <div className="deal-arrow" aria-hidden>⇄</div>
          <div className="subtle tabular" title={`Trade compatibility for ${userName(other)}`}>
            {pct(p.them.compatibility.score)}% for {userName(other)}
          </div>
          <div className="deal-cash">
            {cash === 0 ? "Even trade" : cash > 0 ? `You add ${money(cash)}` : `They add ${money(cash)}`}
          </div>
          <div className="deal-cost">
            <div><span className="subtle">Out of pocket</span> <b className="tabular">{money(outOfPocket)}</b></div>
            <div className="subtle tabular">Buying it used ≈ {money(p.them.givesValue.estimate)}</div>
            <div className="subtle tabular">Fee {money(fee)} each</div>
          </div>
        </div>

        <BottleFlipCard
          side="get"
          label={`You get · from ${userName(other)}`}
          item={p.them.gives}
          value={p.them.givesValue}
          receiverId={viewerId}
          receiverName="you"
          compat={p.me.compatibility}
          excludeItemId={p.me.gives.item.id}
        />
      </div>

      <div className="swipe-actions">
        <button className="btn" onClick={() => onDecide("no")} aria-keyshortcuts="ArrowLeft">✕ Pass</button>
        <button className="btn btn-primary" onClick={() => onDecide("yes")} aria-keyshortcuts="ArrowRight">♥ Trade</button>
      </div>
      <div className="subtle" style={{ textAlign: "center" }}>Tap a card to flip it · ← / → keys to decide</div>
    </section>
  );
}

function BottleFlipCard({
  side,
  label,
  item,
  value,
  note,
  receiverId,
  receiverName,
  compat,
  excludeItemId,
}: {
  side: "give" | "get";
  label: string;
  item: ResolvedItem;
  value: Valuation;
  note?: string;
  receiverId: string;
  receiverName: string;
  compat: Compatibility;
  /** The receiver's own outgoing item, left out of "their shelf". */
  excludeItemId: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const flip = () => setFlipped((f) => !f);
  const backClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, .viz")) return;
    flip();
  };
  const { entry } = item;
  const shelf = flipped ? resolvedItemsOf(receiverId).filter((r) => r.item.id !== excludeItemId) : [];
  const shelfAccords = flipped ? buildProfile(plugin, shelf).weightedSets[radarSpec.key] ?? {} : {};
  const forYou = receiverName === "you";

  return (
    <div className={`flip pair-flip ${side}${flipped ? " flipped" : ""}`}>
      <div className="flip-inner">
        <button type="button" className="face front card" onClick={flip} inert={flipped} aria-label={`${label}: ${entry.name}. Flip to see the stats.`}>
          <Swatch entry={entry}>
            <span className="owner">{label}</span>
            <div className="art"><BottleArt entry={entry} fill={item.item.fill} size={130} /></div>
          </Swatch>
          <div className="front-body">
            <div className="eyebrow">{entry.brand}</div>
            <h3 className="pair-name">{entry.name}</h3>
            <div className="subtle">{itemSubtitle(entry.meta)}</div>
            <div className="pair-facts">
              <span className="tabular">{Math.round(item.item.fill * 100)}% of {item.item.size} {unit}</span>
              <span className="tabular" title={`Range $${Math.round(value.low)}–$${Math.round(value.high)}`}>≈ {money(value.estimate)}</span>
            </div>
            {note && <div className="subtle">{note}</div>}
            <div className="note-chips" style={{ marginTop: 10 }}>
              {topTags(entry).map((t) => <span key={t} className="note">{labelFor(radarSpec.key, t)}</span>)}
            </div>
            <div className="flip-hint">Tap for {forYou ? "your" : `${receiverName}'s`} stats ↻</div>
          </div>
        </button>

        <div className="face back card" inert={!flipped} onClick={backClick}>
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">{forYou ? "For you" : `For ${receiverName}`}</div>
              <div className="pair-name-sm">{entry.name}</div>
            </div>
            <button className="btn icon" onClick={flip} aria-label="Show the bottle">↻</button>
          </div>
          <div className="deal-score sm">
            <b className="tabular">{pct(compat.score)}<small>%</small></b>
            <span>match {forYou ? "for you" : `for ${receiverName}`} <ScoreInfo k="compat" /></span>
          </div>
          <CompatBars c={compat} />
          {flipped && <NoteDiff userId={receiverId} entry={entry} excludeItemId={excludeItemId} compact who={forYou ? "you" : receiverName} />}
          {flipped && (
            <AccordRadar
              compact
              {...axisExtras(radarSpec.key)}
              axes={radarSpec.vocabulary}
              labelFor={(a) => labelFor(radarSpec.key, a)}
              series={[
                { id: "shelf", label: forYou ? "Your shelf" : `${receiverName}'s shelf`, color: "var(--mine)", values: shelfAccords, area: true },
                { id: "this", label: "This bottle", color: "var(--theirs)", values: (entry.features[radarSpec.key] ?? {}) as Record<string, number> },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}

