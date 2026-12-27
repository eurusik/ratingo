'use client';

import { formatWatchTime } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { formatNumber, interpolate, useTranslation } from '@/shared/i18n';
import { shownEpisodeMinutes, summaryNote } from '../model/summary-texts';

export const SUMMARY_GRID =
  'flex flex-col gap-3 lg:grid lg:grid-cols-[1.3fr_1fr_1fr] lg:items-stretch';

export const SUMMARY_TILES = 'grid grid-cols-2 gap-2 md:gap-3 lg:contents';

export const SUMMARY_TILE = 'flex flex-col gap-1 rounded-3xl bg-surface p-4 md:p-5';

interface TileProps {
  label: string;
  count: number;
  minutes: number;
  repeats: number;
}

function Tile({ label, count, minutes, repeats }: TileProps) {
  const { dict, locale } = useTranslation();

  return (
    <div className={SUMMARY_TILE}>
      <dt className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-medium text-muted tabular-nums">
        {label}
        {minutes > 0 ? (
          <span className="text-[13px] font-semibold text-foreground/80 md:text-sm">
            {formatWatchTime(minutes, dict.stats.time, locale)}
          </span>
        ) : null}
      </dt>
      <dd className="text-[26px] leading-none font-extrabold tracking-tight tabular-nums">
        {formatNumber(locale, count)}
      </dd>
      <dd className="min-h-5 text-[13px] text-muted tabular-nums md:text-sm">
        {repeats > 0
          ? interpolate(dict.stats.repeats, { count: formatNumber(locale, repeats) })
          : null}
      </dd>
    </div>
  );
}

export function StatsSummary({ stats }: { stats: WatchStats }) {
  const { dict, locale } = useTranslation();
  const { minutes, movies, episodes } = stats.totals;
  const note = summaryNote(stats, dict.stats, locale);

  return (
    <div className={SUMMARY_GRID}>
      <p className="flex flex-col gap-1 lg:justify-center">
        <span className="text-sm font-medium text-muted">{dict.stats.watchTime}</span>
        <span className="text-[40px] leading-none font-extrabold tracking-tight tabular-nums md:text-5xl">
          {formatWatchTime(minutes, dict.stats.time, locale)}
        </span>
        {note ? (
          <span className="mt-1 text-[13px] text-muted tabular-nums md:text-sm">{note}</span>
        ) : null}
      </p>
      <dl className={SUMMARY_TILES}>
        <Tile
          label={dict.stats.movies}
          count={movies.count}
          minutes={movies.minutes}
          repeats={movies.repeats}
        />
        <Tile
          label={dict.stats.episodes}
          count={episodes.count}
          minutes={shownEpisodeMinutes(stats.totals)}
          repeats={episodes.repeats}
        />
      </dl>
    </div>
  );
}
