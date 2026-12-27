import { MediaType } from '@/common/enums/media-type.enum';

import {
  MONTH_TITLES_LIMIT,
  MOST_REWATCHED_LIMIT,
  TOP_TITLES_LIMIT,
  WATCH_PERIOD,
  type WatchPeriodMode,
} from '../constants/watch-stats.constants';
import {
  type PeriodTitle,
  type RewatchedTitle,
  type TitleRewatch,
  type TitleWatchTime,
  type WatchBucket,
  type WatchComparison,
  type WatchedAmount,
  type WatchHistory,
  type WatchMark,
  type WatchPeriod,
  type WatchStats,
  type WatchTotals,
} from '../entities/watch-stats.entity';

import { MARK_PLACEMENT, type PlacedMark, placeMarks } from './watch-mark-placement.policy';
import {
  bucketKeyOf,
  bucketKeysOfMonth,
  bucketKeysOfYear,
  comparisonWindow,
  periodKeyOf,
  yearKeysBetween,
} from './watch-period.policy';

export interface WatchPeriodRequest {
  mode: WatchPeriodMode;
  at?: string;
}

export function buildWatchStats(
  { marks, rewatches }: WatchHistory,
  { mode, at }: WatchPeriodRequest,
  today: string,
): WatchStats {
  const placed = placeMarks(marks);
  const dated = placed.filter(({ placement }) => placement !== MARK_PLACEMENT.UNDATED);
  const period = resolvePeriod(dated, mode, at, today);
  const isInPeriod = ({ day }: { day: string }): boolean =>
    period.key === null || day.startsWith(period.key);
  const inPeriod = period.key === null ? placed : dated.filter(isInPeriod);
  const onChart = inPeriod.filter(({ placement }) => isOnChart(placement, mode));
  const totals = sumTotals(inPeriod);

  return {
    isEmptyHistory: marks.length === 0,
    period,
    totals,
    comparison: compareWithPrevious(dated, period, today),
    buckets: fillBuckets(onChart, period, today),
    offChartMinutes: totals.minutes - sumMinutes(onChart),
    titles: listTitles(inPeriod).slice(
      0,
      mode === WATCH_PERIOD.MONTH ? MONTH_TITLES_LIMIT : TOP_TITLES_LIMIT,
    ),
    mostRewatched:
      mode === WATCH_PERIOD.MONTH
        ? []
        : rankRewatched(
            rewatches.filter(
              (rewatch) => period.key === null || (rewatch.isDateKnown && isInPeriod(rewatch)),
            ),
          ),
  };
}

function isOnChart(placement: PlacedMark['placement'], mode: WatchPeriodMode): boolean {
  if (placement === MARK_PLACEMENT.AT_ONCE) return mode !== WATCH_PERIOD.MONTH;
  return placement === MARK_PLACEMENT.DAY;
}

function resolvePeriod(
  dated: readonly WatchMark[],
  mode: WatchPeriodMode,
  at: string | undefined,
  today: string,
): WatchPeriod {
  if (mode === WATCH_PERIOD.ALL) {
    return {
      mode,
      key: null,
      isCurrent: true,
      hasPrevious: false,
      hasNext: false,
      latestWatchedKey: null,
    };
  }
  const watchedKeys = dated.map(({ day }) => periodKeyOf(day, mode)).sort();
  const currentKey = periodKeyOf(today, mode);
  const latestWatchedKey = watchedKeys.at(-1) ?? null;
  const key = at ?? latestWatchedKey ?? currentKey;
  return {
    mode,
    key,
    isCurrent: key === currentKey,
    hasPrevious: watchedKeys.length > 0 && watchedKeys[0] < key,
    hasNext: key < currentKey,
    latestWatchedKey,
  };
}

function compareWithPrevious(
  dated: readonly WatchMark[],
  { key }: WatchPeriod,
  today: string,
): WatchComparison | null {
  if (key === null) return null;
  const { firstDay, lastDay, ...window } = comparisonWindow(key, today);
  if (!dated.some(({ day }) => day <= lastDay)) return null;
  return {
    ...window,
    minutes: sumMinutes(dated.filter(({ day }) => day >= firstDay && day <= lastDay)),
  };
}

function fillBuckets(
  onChart: readonly WatchMark[],
  { mode, key }: WatchPeriod,
  today: string,
): WatchBucket[] {
  const marksByKey = groupBy(onChart, ({ day }) => bucketKeyOf(day, mode));
  return bucketKeysOf(mode, key, [...marksByKey.keys()], today).map((bucketKey) => {
    const marks = marksByKey.get(bucketKey) ?? [];
    const { movies, episodes, minutes } = sumTotals(marks);
    return {
      key: bucketKey,
      movies: movies.count,
      episodes: episodes.count,
      minutes,
      titles: mode === WATCH_PERIOD.MONTH ? sumTitles(marks) : [],
    };
  });
}

function bucketKeysOf(
  mode: WatchPeriodMode,
  key: string | null,
  watchedYears: string[],
  today: string,
): string[] {
  if (key !== null) {
    return mode === WATCH_PERIOD.MONTH ? bucketKeysOfMonth(key) : bucketKeysOfYear(key);
  }
  if (watchedYears.length === 0) return [];
  const years = [...watchedYears, periodKeyOf(today, WATCH_PERIOD.YEAR)].sort();
  return yearKeysBetween(years[0], years[years.length - 1]);
}

function listTitles(marks: readonly PlacedMark[]): PeriodTitle[] {
  const atOnce = groupBy(
    marks.filter(({ placement }) => placement === MARK_PLACEMENT.AT_ONCE),
    ({ mediaItemId }) => mediaItemId,
  );
  return sumTitles(marks).map((title) => ({
    ...title,
    atOnceCount: sumCounts(atOnce.get(title.mediaItemId) ?? []),
  }));
}

function sumTitles(marks: readonly WatchMark[]): TitleWatchTime[] {
  return [...groupBy(marks, ({ mediaItemId }) => mediaItemId)]
    .map(([mediaItemId, ofTitle]) => ({
      mediaItemId,
      minutes: sumMinutes(ofTitle),
      count: sumCounts(ofTitle),
      isRepeat: ofTitle.every(({ isRepeat }) => isRepeat),
    }))
    .sort(
      (a, b) =>
        b.minutes - a.minutes || b.count - a.count || compareText(a.mediaItemId, b.mediaItemId),
    );
}

function rankRewatched(rewatches: readonly TitleRewatch[]): RewatchedTitle[] {
  const latestFirst = [...rewatches].sort((a, b) => compareText(b.day, a.day));
  return [...groupBy(latestFirst, ({ mediaItemId }) => mediaItemId)]
    .map(([mediaItemId, ofTitle]) => ({ mediaItemId, times: ofTitle.length }))
    .sort((a, b) => b.times - a.times)
    .slice(0, MOST_REWATCHED_LIMIT);
}

function sumTotals(marks: readonly WatchMark[]): WatchTotals {
  return {
    minutes: sumMinutes(marks),
    movies: sumAmount(marks.filter(({ type }) => type === MediaType.MOVIE)),
    episodes: sumAmount(marks.filter(({ type }) => type === MediaType.SHOW)),
    untimed: marks.reduce((sum, { untimed }) => sum + untimed, 0),
  };
}

function sumAmount(marks: readonly WatchMark[]): WatchedAmount {
  return {
    count: sumCounts(marks),
    minutes: sumMinutes(marks),
    repeats: sumCounts(marks.filter(({ isRepeat }) => isRepeat)),
  };
}

function sumMinutes(marks: readonly WatchMark[]): number {
  return marks.reduce((sum, { minutes }) => sum + minutes, 0);
}

function sumCounts(marks: readonly WatchMark[]): number {
  return marks.reduce((sum, { count }) => sum + count, 0);
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
