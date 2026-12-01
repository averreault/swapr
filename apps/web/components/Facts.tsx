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
  mainSeason,
  plugin,
  retailFacts,
  SeasonIcon,
  seasonExtras,
  seasonStyle,
  trustGrade,
  wheelSpec,
} from "@/lib/category";
import { SCORE_INFO } from "@/lib/info";
import { resolvedItemsOf } from "@/lib/engine";
import { noteColor } from "./fragrance/noteColors";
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

const GROUP_LABEL: Record<string, string> = { top: "Top", middle: "Heart", base: "Base" };

/** One note as a chip with its color. */
export function NoteChip({ note }: { note: string }) {
  const c = noteColor(note);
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
          {newCount} {newCount === 1 ? "note" : "notes"} new to {forUser ? "your shelf" : ""}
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

/** "Best in summer" badge with the season's icon and color. */
export function MainSeasonBadge({ dist, prefix = "Best in" }: { dist: Readonly<Record<string, number>>; prefix?: string }) {
  const s = mainSeason(dist);
  if (!s) {
    return <span className="season-badge all">All-season</span>;
  }
  const st = seasonStyle(s)!;
  return (
    <span className="season-badge" style={{ background: st.wash, boxShadow: `inset 0 0 0 1.5px ${st.color}` }}>
      <SeasonIcon season={s} size={18} />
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
        {...seasonExtras()}
      />
    </div>
  );
}

/**
 * Brand name with its trust grade on the same line, in the same color,
 * e.g. "CHANEL · TRUST A ⓘ".
 */
export function BrandLine({ entry, info: withInfo = true }: { entry: CatalogEntry; /** false inside clickable card fronts (no nested buttons). */ info?: boolean }) {
  const t = trustGrade(entry);
  const info = SCORE_INFO.trust!;
  return (
    <div className="eyebrow brand-line">
      <span className="brand-name">{entry.brand}</span>
      {t && (
        <span className="brand-trust">
          <span aria-hidden>·</span> Trust {t.grade}
          {withInfo && <InfoTip label={`Brand trust ${t.grade}: what does it mean?`}>
            <b>{info.title}</b>
            <div>{info.body}</div>
            <div className="info-scale"><span>{entry.brand}: {t.score} / 100</span></div>
          </InfoTip>}
        </span>
      )}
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
        highlightLabel={`${entry.name}'s dominant accords`}
        series={[
          { id: "shelf", label: "Your shelf", color: "var(--mine)", values: shelfAccords, area: true },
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

const money = (v: number) => `$${Math.round(v)}`;

/** Retail price and price per fluid ounce. */
export function RetailLine({ entry }: { entry: CatalogEntry }) {
  const r = retailFacts(entry);
  return (
    <div className="retail-line">
      <div><span className="subtle">Retail</span> <b className="tabular">{money(r.price)}</b> <span className="subtle">· {r.sizeMl} ml ({r.sizeOz} fl oz)</span></div>
      <div><span className="subtle">Per fl oz</span> <b className="tabular">${r.perOz.toFixed(2)}</b></div>
    </div>
  );
}

export function Description({ entry, clamp }: { entry: CatalogEntry; clamp?: number }) {
  if (!entry.description) return null;
  return (
    <p className="description" style={clamp ? { WebkitLineClamp: clamp } : undefined}>
      {entry.description}
    </p>
  );
}
