import type { WatchPeriod, WatchPeriodMode } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { MY_STATS_ROUTE } from '@/shared/config';
import { localMonthKey } from '@/shared/lib';

export const PERIOD_PARAM = 'period';
export const AT_PARAM = 'at';
export const STATS_MODES: readonly WatchPeriodMode[] = ['month', 'year', 'all'];

const YEAR_LENGTH = 'YYYY'.length;

const KEY_SHAPE: Record<Exclude<WatchPeriodMode, 'all'>, RegExp> = {
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  year: /^\d{4}$/,
};

function isPeriodKey(mode: WatchPeriodMode, key: string): boolean {
  return mode !== 'all' && KEY_SHAPE[mode].test(key);
}

export function parseStatsPeriod(period: string | null, at: string | null): WatchPeriod {
  const mode = STATS_MODES.find((candidate) => candidate === period) ?? 'month';
  return at !== null && isPeriodKey(mode, at) ? { mode, at } : { mode };
}

export function statsHref({ mode, at }: WatchPeriod): string {
  const params = new URLSearchParams({ [PERIOD_PARAM]: mode });
  if (at !== undefined) params.set(AT_PARAM, at);
  return `${MY_STATS_ROUTE}?${params}`;
}

export function isYearKey(key: string): boolean {
  return key.length === YEAR_LENGTH;
}

export function yearOf(key: string): string {
  return key.slice(0, YEAR_LENGTH);
}

export function stepKey(key: string, step: -1 | 1): string {
  if (isYearKey(key)) return String(Number(key) + step);
  const [year, month] = key.split('-').map(Number);
  return localMonthKey(new Date(year, month - 1 + step, 1));
}

function currentKey(mode: WatchPeriodMode, now: number): string {
  const month = localMonthKey(new Date(now));
  return mode === 'year' ? yearOf(month) : month;
}

export interface PeriodSteps {
  previous?: WatchPeriod;
  next?: WatchPeriod;
}

export function periodSteps(
  { mode, at }: WatchPeriod,
  shown: WatchStats | undefined,
  now: number,
): PeriodSteps {
  const shownKey = shown?.period.mode === mode ? shown.period.key : null;
  const key = at ?? shownKey;
  if (key === null) return {};
  const hasPrevious = shownKey === null || key > shownKey || shown?.period.hasPrevious === true;
  return {
    previous: hasPrevious ? { mode, at: stepKey(key, -1) } : undefined,
    next: key < currentKey(mode, now) ? { mode, at: stepKey(key, 1) } : undefined,
  };
}

export function periodInMode(shown: WatchStats | undefined, mode: WatchPeriodMode): WatchPeriod {
  const key = shown?.period.key ?? null;
  if (key === null || mode === 'all') return { mode };
  if (mode === 'year') return { mode, at: yearOf(key) };
  const lastWatchedMonth = shown?.buckets.findLast(
    (bucket) => bucket.movies + bucket.episodes > 0,
  )?.key;
  return isYearKey(key) && lastWatchedMonth ? { mode, at: lastWatchedMonth } : { mode };
}
