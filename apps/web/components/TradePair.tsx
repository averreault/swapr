"use client";

import type { ResolvedItem, TradeProposal, Valuation } from "@qzips/core";
import { useState, type MouseEvent, type ReactNode } from "react";
import { amountText, itemSubtitle, labelFor, plugin } from "@/lib/category";
import { userName } from "@/lib/engine";
import { BottleArt } from "./BottleArt";
import {
  BrandLine,
  CategoryFacts,
  Description,
  entryMainSeasonDist,
  FitRadar,
  MainSeasonBadge,
  NotePyramid,
  RatingLine,
  RetailLine,
  BuyNew,
} from "./Facts";
import { Swatch, topTags } from "./TradeParts";
import { useFlipHeight } from "./useFlipHeight";

const money = (v: number) => `$${Math.round(Math.abs(v))}`;

interface Props {
  proposal: TradeProposal;
  viewerId: string;
  /** Action buttons (Pass / Like on Discover). */
  actions?: ReactNode;
  /** Label for the bottle you'd get, e.g. "You get · from Riley". */
  getLabel?: string;
  /** Inside a trade: the cash on the table (+ = you add) instead of the suggestion. */
  cash?: number;
  /** What that cash is, e.g. "Agreed". */
  cashLabel?: string;
}

/**
 * The trade as two equal-size cards: your bottle on the left (static), theirs
 * on the right. Tap theirs to flip it to its scorecard; both cards grow
 * together so they always match.
 */
export function TradePair({ proposal: p, viewerId, actions, getLabel, cash: cashOverride, cashLabel }: Props) {
  const other = p.them.userId;
  const cash = cashOverride ?? p.suggestedCash; // + = you add cash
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
            {cashLabel && <div className="subtle" style={{ fontWeight: 400 }}>{cashLabel}</div>}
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

/** Front-of-card basics shared by both sides. */
function CardBasics({ item, value, children, inButton = false }: { item: ResolvedItem; value: Valuation; children?: ReactNode; inButton?: boolean }) {
  const { entry } = item;
  return (
    <>
      <BrandLine entry={entry} info={!inButton} />
      <h3 className="pair-name">{entry.name}</h3>
      <div className="subtle">{itemSubtitle(entry.meta)}</div>
      <RatingLine entry={entry} />
      <div className="pair-facts">
        <span className="tabular">{amountText(item.item)}</span>
        <span className="tabular" title={`Range $${Math.round(value.low)}–$${Math.round(value.high)}`}>≈ {money(value.estimate)}</span>
      </div>
      {children}
    </>
  );
}

/** Your own bottle: no flip. Its picture area absorbs extra height so it matches the other card. */
function StaticBottleCard({ label, item, value, note }: { label: string; item: ResolvedItem; value: Valuation; note?: string }) {
  const { entry } = item;
  return (
    <div className="pair-flip give">
      <div className="card pair-static">
        <Swatch entry={entry}>
          <span className="owner">{label}</span>
          <div className="art"><BottleArt entry={entry} fill={item.item.fill} size={130} count={item.item.size} /></div>
        </Swatch>
        <div className="front-body">
          <CardBasics item={item} value={value}>
            {note && <div className="subtle">{note}</div>}
            <div className="note-chips" style={{ marginTop: 10 }}>
              {topTags(entry).map((t) => <span key={t} className="note">{labelFor(plugin.viz.radarFeature, t)}</span>)}
            </div>
          </CardBasics>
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
  const { frontRef, backRef, style } = useFlipHeight(flipped);
  const flip = () => setFlipped((f) => !f);
  const backClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, .viz")) return;
    flip();
  };
  const { entry } = item;

  return (
    <div className={`flip pair-flip get auto-flip${flipped ? " flipped" : ""}`} style={style}>
      <div className="flip-inner">
        <button type="button" className="face front card" onClick={flip} inert={flipped} aria-label={`${label}: ${entry.name}. Flip to see its scorecard.`}>
          <div ref={frontRef} className="face-content">
            <Swatch entry={entry}>
              <span className="owner">{label}</span>
              <div className="art"><BottleArt entry={entry} fill={item.item.fill} size={130} count={item.item.size} /></div>
            </Swatch>
            <div className="front-body">
              <CardBasics item={item} value={value} inButton>
                <div style={{ marginTop: 8 }}><MainSeasonBadge dist={entryMainSeasonDist(entry)} /></div>
                <div className="flip-hint">Tap for the scorecard ↻</div>
              </CardBasics>
            </div>
          </div>
        </button>

        <div className="face back card scorecard" inert={!flipped} onClick={backClick}>
          <div ref={backRef} className="face-content scorecard-body">
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
              <div style={{ minWidth: 0 }}>
                <BrandLine entry={entry} />
                <div className="pair-name-sm">{entry.name}</div>
              </div>
              <button className="btn icon" onClick={flip} aria-label="Show the bottle">↻</button>
            </div>
            <Description entry={entry} />
            <CategoryFacts entry={entry} />
            {flipped && <FitRadar entry={entry} viewerId={viewerId} excludeItemId={excludeItemId} />}
            {flipped && <NotePyramid entry={entry} compact />}
            <RetailLine entry={entry} />
            <BuyNew entry={entry} />
          </div>
        </div>
      </div>
    </div>
  );
}
