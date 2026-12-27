'use client';

import { useRef, useState } from 'react';
import { formatWatchTime } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import { useRememberedState } from '@/shared/lib';
import { dayName } from '../model/period-names';
import { titlesOfDay, titlesOfPeriod } from '../model/title-rows';
import { StatsEmpty } from './stats-empty';
import { StatsSummary } from './stats-summary';
import { MostRewatched, WatchedTitles } from './title-lists';
import { WatchChart } from './watch-chart';

export const STATS_COLUMN = 'flex flex-col gap-3 md:gap-4';

function StatsNotes({ stats }: { stats: WatchStats }) {
  const { dict, locale } = useTranslation();
  const { period, totals, offChartMinutes } = stats;
  const notes = [
    period.mode === 'all' &&
      offChartMinutes > 0 &&
      interpolate(dict.stats.undated, {
        time: formatWatchTime(offChartMinutes, dict.stats.time, locale),
      }),
    totals.untimed > 0 && formatCount(totals.untimed, dict.stats.untimed, locale),
  ].filter((note) => note !== false);

  return notes.map((note) => (
    <p key={note} className="text-[13px] text-muted md:text-sm">
      {note}
    </p>
  ));
}

export function PeriodStats({ stats, now }: { stats: WatchStats; now: number }) {
  const { dict, locale } = useTranslation();
  const memorySlot = `stats-${stats.period.mode}-${stats.period.key}`;
  const [picked, setPicked] = useRememberedState<string | null>(`${memorySlot}-picked`, null);
  const [isExpanded, setIsExpanded] = useRememberedState(`${memorySlot}-expanded`, false);
  const [listHeight, setListHeight] = useState<number>();
  const listRef = useRef<HTMLDivElement>(null);
  const { period, totals } = stats;
  if (totals.movies.count + totals.episodes.count === 0) {
    return <StatsEmpty stats={stats} now={now} />;
  }

  const pick = (key: string | null) => {
    if (picked === null) setListHeight(listRef.current?.offsetHeight);
    setPicked(key);
  };
  const isMonth = period.mode === 'month';
  const dayTitles = isMonth && picked !== null ? titlesOfDay(stats, picked) : [];
  const isDayShown = picked !== null && dayTitles.length > 0;
  const periodHeading = isMonth ? dict.stats.watched : dict.stats.longest;

  return (
    <div className={STATS_COLUMN}>
      <StatsSummary stats={stats} />
      <WatchChart stats={stats} picked={picked} onPick={pick} />
      <div ref={listRef} style={{ minHeight: isDayShown ? listHeight : undefined }}>
        <WatchedTitles
          title={isDayShown ? dayName(picked, locale) : periodHeading}
          titles={isDayShown ? dayTitles : titlesOfPeriod(stats)}
          isExpanded={isDayShown || isExpanded}
          onExpand={() => setIsExpanded(true)}
        />
      </div>
      <StatsNotes stats={stats} />
      <MostRewatched titles={stats.mostRewatched} />
    </div>
  );
}
