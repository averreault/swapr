"use client";

import type { TradeProposal } from "@qzips/core";
import { useState, type MouseEvent, type ReactNode } from "react";
import { CategoryChip, itemSubtitle, plugin } from "@/lib/category";
import { userName } from "@/lib/engine";
import { likeKindOf } from "@/lib/store";
import { BottleArt } from "./BottleArt";
import { BottleSeasons, Description, entryMainSeasonDist, MainSeasonBadge, NotePyramid, TrustBadge } from "./Facts";
import { Swatch, topTags } from "./TradeParts";

const money = (v: number) => `$${Math.round(Math.abs(v))}`;

interface Props {
  proposal: TradeProposal;
  viewerId: string;
  /** "incoming": they liked your bottle. "sent": you liked theirs. */
  direction: "incoming" | "sent";
  actions?: ReactNode;
}

/**
 * Hinge-style like card. Front: the bottle, its name and who liked you.
 * Tap to flip to its scorecard: main season and a big season wheel, what you
 * give and get, a short description, brand trust and the color-coded notes.
 */
export function LikeCard({ proposal: p, viewerId, direction, actions }: Props) {
  const [flipped, setFlipped] = useState(false);
  const incoming = p.them.gives;
  const entry = incoming.entry;
  const flip = () => setFlipped((f) => !f);
  // Clicking empty space on the back flips it too; charts and buttons don't.
  const backClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, .viz")) return;
    flip();
  };
  const cash = p.suggestedCash;
  const who = userName(p.them.userId);
  const kind = likeKindOf(p);

  return (
    <div className={`flip like-flip${flipped ? " flipped" : ""}`}>
      <div className="flip-inner">
        {/* ---------- front ---------- */}
        <button
          type="button"
          className="face front card"
          onClick={flip}
          inert={flipped}
          aria-label={`${entry.name} by ${entry.brand}, from ${who}. Show its scorecard.`}
        >
          <Swatch entry={entry}>
            <span className="owner">
              {direction === "incoming" ? `♥ ${who} liked you` : `You liked ${kind === "bottle" ? "this bottle" : "this trade"} · ${who}`}
            </span>
            <div className="art"><BottleArt entry={entry} fill={incoming.item.fill} size={190} /></div>
          </Swatch>
          <div className="front-body">
            <div className="eyebrow">{entry.brand}</div>
            <h2>{entry.name}</h2>
            <div className="subtle">{itemSubtitle(entry.meta)} · {Math.round(incoming.item.fill * 100)}% of {incoming.item.size} {plugin.valuation.unit}</div>
            <div className="row" style={{ marginTop: 10, justifyContent: "space-between" }}>
              <span className="muted" style={{ fontSize: 13 }}>
                {direction === "incoming" ? "Wants" : "For"} your <b style={{ color: "var(--ink)" }}>{p.me.gives.entry.name}</b>
              </span>
              <MainSeasonBadge dist={entryMainSeasonDist(entry)} />
            </div>
            <div className="note-chips" style={{ marginTop: 12 }}>
              {topTags(entry).map((t) => <CategoryChip key={t} featureKey={plugin.viz.radarFeature} category={t} />)}
            </div>
            <div className="flip-hint">Tap for the scorecard ↻</div>
          </div>
        </button>

        {/* ---------- back: scorecard ---------- */}
        <div className="face back card scorecard" inert={!flipped} onClick={backClick}>
          <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">{who}'s {entry.name}</div>
              <div className="subtle">{entry.brand}</div>
            </div>
            <button className="btn icon" onClick={flip} aria-label="Show the bottle">↻</button>
          </div>

          {flipped && <BottleSeasons entry={entry} />}

          <div className="give-get">
            <div>
              <div className="subtle">You give</div>
              <b>{p.me.gives.entry.name}</b>
              <div className="subtle tabular">≈ {money(p.me.givesValue.estimate)}</div>
            </div>
            <div className="give-get-arrow" aria-hidden>⇄</div>
            <div>
              <div className="subtle">You get</div>
              <b>{entry.name}</b>
              <div className="subtle tabular">≈ {money(p.them.givesValue.estimate)}</div>
            </div>
            <div className="give-get-cash">{cash === 0 ? "Even trade" : cash > 0 ? `You add ${money(cash)}` : `They add ${money(cash)}`}</div>
          </div>

          <div className="facts-row"><TrustBadge entry={entry} /></div>
          <Description entry={entry} clamp={3} />
          {flipped && <NotePyramid entry={entry} forUser={viewerId} excludeItemId={p.me.gives.item.id} compact />}

          {actions && <div className="row like-actions">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
