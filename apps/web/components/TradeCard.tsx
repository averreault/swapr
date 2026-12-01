"use client";

import type { TradeProposal } from "@qzips/core";
import { useRef, useState } from "react";
import { CategoryChip, itemSubtitle, plugin } from "@/lib/category";
import { catalog, userName } from "@/lib/engine";
import { BottleArt } from "./BottleArt";
import { BottleGauge, NoteDiff, ScoreInfo, scoreChips, Swatch, topTags, ValueScale } from "./TradeParts";

interface Props {
  proposal: TradeProposal;
  viewerId: string;
  onDecide: (d: "yes" | "no") => void;
}

const THRESHOLD = 110;

export function TradeCard({ proposal: p, viewerId, onDecide }: Props) {
  const [dx, setDx] = useState(0);
  const [settling, setSettling] = useState(false);
  const start = useRef<number | null>(null);
  const incoming = p.them.gives;
  const nearestEntry = p.me.receivesScores.nearest ? catalog.get(p.me.receivesScores.nearest.catalogId) : undefined;
  const { unit } = plugin.valuation;

  const release = () => {
    start.current = null;
    if (Math.abs(dx) > THRESHOLD) {
      const d = dx > 0 ? "yes" : "no";
      setSettling(true);
      setDx(dx > 0 ? 600 : -600);
      setTimeout(() => {
        setDx(0);
        setSettling(false);
        onDecide(d);
      }, 220);
    } else {
      setSettling(true);
      setDx(0);
      setTimeout(() => setSettling(false), 250);
    }
  };

  return (
    <article
      className={`card trade-card ${start.current !== null ? "dragging" : ""} ${settling ? "settle" : ""}`}
      style={{ transform: `translateX(${dx}px) rotate(${dx / 30}deg)`, opacity: 1 - Math.min(0.6, Math.abs(dx) / 900) }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        start.current = e.clientX;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => start.current !== null && setDx(e.clientX - start.current)}
      onPointerUp={release}
      onPointerCancel={release}
      aria-label={`Proposed trade: your ${p.me.gives.entry.name} for ${userName(p.them.userId)}'s ${incoming.entry.name}`}
    >
      <Swatch entry={incoming.entry}>
        <span className="owner">from {userName(p.them.userId)}</span>
        <span style={{ position: "absolute", left: 18, bottom: -6, filter: "drop-shadow(0 6px 10px rgba(0,0,0,.18))" }}>
          <BottleArt entry={incoming.entry} fill={incoming.item.fill} size={112} />
        </span>
        {dx > 40 && <span className="stamp yes">TRADE</span>}
        {dx < -40 && <span className="stamp no">PASS</span>}
      </Swatch>

      <div className="trade-body">
        <div>
          <div className="eyebrow">{incoming.entry.brand}</div>
          <h2>{incoming.entry.name}</h2>
          <div className="subtle">{itemSubtitle(incoming.entry.meta)}</div>
          <div className="note-chips" style={{ marginTop: 8 }}>
            {topTags(incoming.entry).map((t) => <CategoryChip key={t} featureKey={plugin.viz.radarFeature} category={t} />)}
          </div>
        </div>

        {(() => {
          const { lead, rest } = scoreChips(p);
          return (
            <>
              <div className="lead-scores" style={{ gridTemplateColumns: `repeat(${lead.length}, 1fr)` }}>
                {lead.map((c) => (
                  <div className="lead-score" key={c.key}>
                    <b className="tabular">{c.value}<small>%</small></b>
                    <span>{c.label}</span>
                    <ScoreInfo k={c.key} />
                  </div>
                ))}
              </div>
              <div className="scores" style={{ gridTemplateColumns: `repeat(${rest.length}, 1fr)` }}>
                {rest.map((c) => (
                  <div className="score" key={c.key}>
                    <b className="tabular">{c.value}</b>
                    <span>{c.label} <ScoreInfo k={c.key} /></span>
                  </div>
                ))}
              </div>
            </>
          );
        })()}

        {nearestEntry && (
          <div className="subtle" style={{ marginTop: -6 }}>
            Closest single bottle on your shelf: <b style={{ color: "var(--ink)" }}>{nearestEntry.name}</b>
            {p.me.receivesScores.gapFill > 0.25 && <> · fills a gap in your collection</>}
          </div>
        )}

        <BottleGauge fill={incoming.item.fill} size={incoming.item.size} tolerance={plugin.valuation.fillUncertainty} unit={unit} />

        <ValueScale
          mine={p.me.givesValue}
          theirs={p.them.givesValue}
          cash={p.suggestedCash}
          mineName={p.me.gives.entry.name}
          theirsName={incoming.entry.name}
        />

        <NoteDiff viewerId={viewerId} entry={incoming.entry} excludeItemId={p.me.gives.item.id} />

        <div className="swipe-actions">
          <button className="btn" onClick={() => onDecide("no")} aria-keyshortcuts="ArrowLeft">✕ Pass</button>
          <button className="btn btn-primary" onClick={() => onDecide("yes")} aria-keyshortcuts="ArrowRight">♥ Trade</button>
        </div>
        <div className="subtle" style={{ textAlign: "center", marginTop: -6 }}>Drag the card or use ← / → keys</div>
      </div>
    </article>
  );
}
