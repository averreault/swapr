"use client";

import type { ResolvedItem, TradeProposal, Valuation } from "@qzips/core";
import { useState, type MouseEvent, type ReactNode } from "react";
import { itemSubtitle, labelFor, plugin } from "@/lib/category";
import { userName } from "@/lib/engine";
import { BottleArt } from "./BottleArt";
import { BottleSeasons, Description, entryMainSeasonDist, MainSeasonBadge, NotePyramid, RetailLine, TrustBadge } from "./Facts";
import { ScoreInfo, Swatch, topTags } from "./TradeParts";

const { unit } = plugin.valuation;
const money = (v: number) => `$${Math.round(Math.abs(v))}`;
const pct = (x: number) => Math.round(x * 100);

interface Props {
  proposal: TradeProposal;
  viewerId: string;
  /** Action buttons (Pass / Like bottle / Like trade, or Accept on Likes). */
  actions?: ReactNode;
  /** Label for the bottle you'd get, e.g. "You get · from Riley". */
  getLabel?: string;
}

/**
 * The trade as two cards: your bottle on the left (static), theirs on the
 * right. Tap their bottle to flip it to its scorecard: seasons, notes,
 * description, brand trust and retail price.
 */
export function TradePair({ proposal: p, viewerId, actions, getLabel }: Props) {
  const other = p.them.userId;
  const cash = p.suggestedCash; // + = you add cash
  const myRating = p.me.gives.item.rating;

  return (
    <section className="pair" aria-label={`Suggested trade: your ${p.me.gives.entry.name} for ${userName(other)}'s ${p.them.gives.entry.name}`}>
      <div className="pair-cards">
        <StaticBottleCard
          label="You give"
          item={p.me.gives}
          value={p.me.givesValue}
          note={myRating ? `You rate it ${"★".repeat(myRating)}${"☆".repeat(5 - myRating)}` : undefined}
        />

        <div className="deal">
          <div className="deal-arrow" aria-hidden>⇄</div>
          <div className="deal-cash">
            {cash === 0 ? "Even trade" : cash > 0 ? `You add ${money(cash)}` : `They add ${money(cash)}`}
          </div>
          <div className="deal-cost subtle tabular">
            <div>You give ≈ {money(p.me.givesValue.estimate)}</div>
            <div>You get ≈ {money(p.them.givesValue.estimate)}</div>
          </div>
        </div>

        <ScorecardFlipCard
          label={getLabel ?? `You get · from ${userName(other)}`}
          item={p.them.gives}
          value={p.them.givesValue}
          viewerId={viewerId}
          excludeItemId={p.me.gives.item.id}
          proposal={p}
        />
      </div>

      {actions && <div className="swipe-actions">{actions}</div>}
    </section>
  );
}

/** Your own bottle: no flip, just the facts. */
function StaticBottleCard({ label, item, value, note }: { label: string; item: ResolvedItem; value: Valuation; note?: string }) {
  const { entry } = item;
  return (
    <div className="pair-flip give">
      <div className="card pair-static">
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
            {topTags(entry).map((t) => <span key={t} className="note">{labelFor(plugin.viz.radarFeature, t)}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The bottle you'd get. Front: picture and basics. Back: the scorecard. */
export function ScorecardFlipCard({
  label,
  item,
  value,
  viewerId,
  excludeItemId,
  proposal,
}: {
  label: string;
  item: ResolvedItem;
  value: Valuation;
  viewerId: string;
  excludeItemId?: string;
  proposal?: TradeProposal;
}) {
  const [flipped, setFlipped] = useState(false);
  const flip = () => setFlipped((f) => !f);
  const backClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, .viz")) return;
    flip();
  };
  const { entry } = item;
  const s = proposal?.me.receivesScores;

  return (
    <div className={`flip pair-flip get${flipped ? " flipped" : ""}`}>
      <div className="flip-inner">
        <button type="button" className="face front card" onClick={flip} inert={flipped} aria-label={`${label}: ${entry.name}. Flip to see its scorecard.`}>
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
            <div style={{ marginTop: 8 }}><MainSeasonBadge dist={entryMainSeasonDist(entry)} /></div>
            <div className="flip-hint">Tap for the scorecard ↻</div>
          </div>
        </button>

        <div className="face back card scorecard" inert={!flipped} onClick={backClick}>
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">{entry.brand}</div>
              <div className="pair-name-sm">{entry.name}</div>
            </div>
            <button className="btn icon" onClick={flip} aria-label="Show the bottle">↻</button>
          </div>
          <div className="facts-row">
            <TrustBadge entry={entry} />
            {s && (
              <>
                <span className="mini-score">Similarity <b className="tabular">{pct(s.similarity.overall)}</b> <ScoreInfo k="similarity" /></span>
                <span className="mini-score">Something new you'll like <b className="tabular">{pct(s.serendipity)}</b> <ScoreInfo k="new" /></span>
              </>
            )}
          </div>
          <Description entry={entry} />
          {flipped && <BottleSeasons entry={entry} compact />}
          {flipped && <NotePyramid entry={entry} forUser={viewerId} excludeItemId={excludeItemId} compact />}
          <RetailLine entry={entry} />
        </div>
      </div>
    </div>
  );
}
