"use client";

/**
 * Scorecard building blocks shared by Discover, Likes, My shelf, Compare and
 * Trades: color-coded note pyramid, main season, season wheel for one
 * bottle, brand trust grade and retail price.
 */
import { readDistribution, readTagGroups, readTags, type CatalogEntry } from "@qzips/core";
import {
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
import { SeasonWheel } from "./viz/SeasonWheel";

const GROUP_LABEL: Record<string, string> = { top: "Top", middle: "Heart", base: "Base" };

/** One note as a chip with its color. */
export function NoteChip({ note, isNew }: { note: string; isNew?: boolean }) {
  const c = noteColor(note);
  return (
    <span className="note note-colored" style={{ ["--note" as string]: c }}>
      <i aria-hidden />
      {note}
      {isNew && <span className="note-new" title="Not on your shelf yet">new</span>}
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
            {notes.map((n) => <NoteChip key={n} note={n} isNew={owned ? !owned.has(n) : false} />)}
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
export function BottleSeasons({ entry, compact = false }: { entry: CatalogEntry; compact?: boolean }) {
  const dist = readDistribution(entry, wheelSpec);
  return (
    <div className="bottle-seasons">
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
