"use client";

/**
 * Scorecard building blocks shared by Discover, Likes, My shelf, Compare and
 * Trades: color-coded note pyramid, main season, season wheel for one
 * bottle, brand trust grade and retail price.
 */
import { buildProfile, readDistribution, readTagGroups, readTags, readWeighted, type CatalogEntry, type WeightedSetFeature } from "@qzips/core";
import {
  axisExtras,
  labelFor,
  mainWheelCategory,
  plugin,
  trustGrade,
  ui,
  wheel,
  wheelExtras,
  WheelIcon,
  wheelSpec,
  wheelStyle,
} from "@/lib/category";
import { SCORE_INFO } from "@/lib/info";
import { resolvedItemsOf } from "@/lib/engine";
import { useId, useState } from "react";
import { InfoTip } from "./InfoTip";
import { AccordRadar } from "./viz/AccordRadar";
import { SeasonWheel } from "./viz/SeasonWheel";

const radarSpec = plugin.features.find((f) => f.key === plugin.viz.radarFeature) as WeightedSetFeature;

/** The top accords of a set of accord values (what the radar highlights). */
export function dominantAccords(values: Readonly<Record<string, number>>, n = 3) {
  return Object.entries(values)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

const GROUP_LABEL = ui.groupLabels;

/** One note as a chip with its color. */
export function NoteChip({ note }: { note: string }) {
  const c = ui.noteColor(note);
  return (
    <span className="note note-colored" style={{ ["--note" as string]: c }}>
      <i aria-hidden />
      {note}
    </span>
  );
}

/**
 * The note pyramid as three labeled rows (Top / Heart / Base), each note
 * color-coded. Pass `forUser` to mark notes that aren't on that shelf yet.
 */
export function NotePyramid({
  entry,
  forUser,
  excludeItemId,
  compact = false,
}: {
  entry: CatalogEntry;
  forUser?: string;
  excludeItemId?: string;
  compact?: boolean;
}) {
  const key = plugin.viz.tagFeature;
  if (!key) return null;
  const groups = readTagGroups(entry, key);
  const owned = forUser
    ? new Set(resolvedItemsOf(forUser).filter((r) => r.item.id !== excludeItemId).flatMap((r) => readTags(r.entry, key)))
    : null;
  const newCount = owned ? [...new Set(readTags(entry, key))].filter((n) => !owned.has(n)).length : 0;
  return (
    <div className={`pyramid${compact ? " compact" : ""}`}>
      {owned && newCount > 0 && (
        <div className="subtle" style={{ fontSize: 12, marginBottom: 4 }}>
          {newCount} {newCount === 1 ? "note" : "notes"} new to {forUser ? `your ${ui.words.shelf}` : ""}
        </div>
      )}
      {Object.entries(groups).map(([g, notes]) => (
        <div className="pyramid-row" key={g}>
          <span className="pyramid-label">{GROUP_LABEL[g] ?? g}</span>
          <span className="note-chips">
            {notes.map((n) => <NoteChip key={n} note={n} />)}
          </span>
        </div>
      ))}
    </div>
  );
}

/** "Best in summer" / "Best with red meat" badge with the category's icon and color. */
export function MainSeasonBadge({ dist, prefix = wheel.badgePrefix }: { dist: Readonly<Record<string, number>>; prefix?: string }) {
  const s = mainWheelCategory(dist);
  if (!s) {
    return <span className="season-badge all">{wheel.allLabel}</span>;
  }
  const st = wheelStyle(s)!;
  return (
    <span className="season-badge" style={{ background: st.wash, boxShadow: `inset 0 0 0 1.5px ${st.color}` }}>
      <WheelIcon category={s} size={18} />
      {prefix} {st.label.toLowerCase()}
    </span>
  );
}

export function entryMainSeasonDist(entry: CatalogEntry) {
  return readDistribution(entry, wheelSpec);
}

/** Season wheel for a single bottle, plus its main-season badge. */
export function BottleSeasons({ entry, compact = false, small = false }: { entry: CatalogEntry; compact?: boolean; small?: boolean }) {
  const dist = readDistribution(entry, wheelSpec);
  return (
    <div className={`bottle-seasons${small ? " small" : ""}`}>
      <MainSeasonBadge dist={dist} />
      <SeasonWheel
        compact={compact}
        categories={wheelSpec.categories}
        labelFor={(c) => labelFor(wheelSpec.key, c)}
        fill={dist}
        fillLabel={entry.name}
        {...wheelExtras()}
      />
    </div>
  );
}

/** Brand name line on cards and scorecards. */
export function BrandLine({ entry }: { entry: CatalogEntry; /** kept for call-site compatibility */ info?: boolean }) {
  return (
    <div className="eyebrow brand-line">
      <span className="brand-name">{entry.brand}</span>
    </div>
  );
}

/** Community rating and how many ratings it's based on. */
export function RatingLine({ entry }: { entry: CatalogEntry }) {
  const rating = Number(entry.meta?.rating);
  if (!rating) return null;
  const full = Math.round(rating);
  return (
    <div className="rating-line" aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${entry.dataPoints.toLocaleString()} ratings`}>
      <span className="stars-static" aria-hidden>{"★".repeat(full)}<span>{"★".repeat(5 - full)}</span></span>
      <b className="tabular">{rating.toFixed(1)}</b>
      <span className="subtle tabular">· {entry.dataPoints.toLocaleString()} ratings</span>
    </div>
  );
}

/**
 * "How X fits your collection": the viewer's shelf (blue) and what this
 * bottle brings (green), with the bottle's dominant accords highlighted.
 */
export function FitRadar({ entry, viewerId, excludeItemId, compact = true }: { entry: CatalogEntry; viewerId: string; excludeItemId?: string; compact?: boolean }) {
  const shelf = resolvedItemsOf(viewerId).filter((r) => r.item.id !== excludeItemId);
  const shelfAccords = buildProfile(plugin, shelf).weightedSets[radarSpec.key] ?? {};
  const bottle = readWeighted(entry, radarSpec.key);
  return (
    <div className="fit-radar">
      <div className="fit-title">How {entry.name} fits your collection</div>
      <AccordRadar
        compact={compact}
        {...axisExtras(radarSpec.key)}
        axes={radarSpec.vocabulary}
        labelFor={(a) => labelFor(radarSpec.key, a)}
        highlight={dominantAccords(bottle)}
        highlightLabel={`${entry.name}'s dominant ${ui.words.radar}`}
        series={[
          { id: "shelf", label: `Your ${ui.words.shelf}`, color: "var(--mine)", values: shelfAccords, area: true },
          { id: "this", label: `${entry.name} adds`, color: "var(--theirs)", values: bottle },
        ]}
      />
    </div>
  );
}

/** Brand trust letter grade with an explanation. */
export function TrustBadge({ entry }: { entry: CatalogEntry }) {
  const t = trustGrade(entry);
  if (!t) return null;
  const info = SCORE_INFO.trust!;
  return (
    <span className={`trust-badge grade-${t.grade}`}>
      Brand trust <b>{t.grade}</b>
      <InfoTip label={`What is ${info.title}?`}>
        <b>{info.title}</b>
        <div>{info.body}</div>
        <div className="info-scale"><span>{entry.brand}: {t.score} / 100</span></div>
      </InfoTip>
    </span>
  );
}

/** Price facts, from the category: retail and per fl oz, or release and market price. */
export function RetailLine({ entry }: { entry: CatalogEntry }) {
  const Line = ui.RetailLine;
  return <Line entry={entry} />;
}

/**
 * "Buy new": verified stores selling this item new (discounters first, then
 * the brand), so people can check the price themselves or skip the used
 * offer. Opens an inline list (no popover, so card edges can't clip it).
 * Greyed out when no verified store was found.
 */
export function BuyNew({ entry, compact = false }: { entry: CatalogEntry; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const links = entry.buyNew ?? [];
  const listId = useId();
  if (!links.length) {
    return (
      <div className={`buy-new${compact ? " compact" : ""}`}>
        <button type="button" className="btn btn-sm buy-btn" disabled aria-disabled title="We couldn't find a store selling this new">
          Buy new
        </button>
        <span className="subtle">No store found selling it new</span>
      </div>
    );
  }
  return (
    <div className={`buy-new${compact ? " compact" : ""}`}>
      <button
        type="button"
        className="btn btn-sm buy-btn"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
      >
        Buy new {open ? "▴" : "▾"}
      </button>
      {!open && <span className="subtle">{links.length} {links.length === 1 ? "store" : "stores"}</span>}
      {open && (
        <ul id={listId} className="buy-list">
          {links.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer">
                <b>{l.retailer}</b>
                <span className="subtle">{l.kind === "discounter" ? "Discount retailer" : "Official brand store"}</span>
                <span aria-hidden>↗</span>
              </a>
            </li>
          ))}
          <li className="subtle buy-note">Opens the store in a new tab. Prices and stock are set by the store.</li>
        </ul>
      )}
    </div>
  );
}

/** Category-only scorecard facts (wine: vintage, region, grapes, structure, drinking window). */
export function CategoryFacts({ entry }: { entry: CatalogEntry }) {
  const Extra = ui.ExtraFacts;
  return Extra ? <Extra entry={entry} /> : null;
}

export function Description({ entry, clamp }: { entry: CatalogEntry; clamp?: number }) {
  if (!entry.description) return null;
  return (
    <p className="description" style={clamp ? { WebkitLineClamp: clamp } : undefined}>
      {entry.description}
    </p>
  );
}
