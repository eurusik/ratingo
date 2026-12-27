import { daysInCalendarMonth } from '@/common/utils/date.util';

import {
  COMPARISON_BASIS,
  type ComparisonBasis,
  WATCH_PERIOD,
  type WatchPeriodMode,
} from '../constants/watch-stats.constants';

type KeyedPeriodMode = Exclude<WatchPeriodMode, typeof WATCH_PERIOD.ALL>;

export interface ComparisonWindow {
  key: string;
  basis: ComparisonBasis;
  firstDay: string;
  lastDay: string;
}

const MONTHS_PER_YEAR = 12;
const YEAR_LENGTH = 'YYYY'.length;
const MONTH_LENGTH = 'YYYY-MM'.length;

const PERIOD_KEY: Record<KeyedPeriodMode, RegExp> = {
  [WATCH_PERIOD.MONTH]: /^\d{4}-(0[1-9]|1[0-2])$/,
  [WATCH_PERIOD.YEAR]: /^\d{4}$/,
};

const PERIOD_KEY_LENGTH: Record<KeyedPeriodMode, number> = {
  [WATCH_PERIOD.MONTH]: MONTH_LENGTH,
  [WATCH_PERIOD.YEAR]: YEAR_LENGTH,
};

const padded = (value: number, length: number): string => String(value).padStart(length, '0');

const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);

export function isPeriodKey(mode: WatchPeriodMode, key: string): boolean {
  return mode !== WATCH_PERIOD.ALL && PERIOD_KEY[mode].test(key);
}

export function periodKeyOf(day: string, mode: KeyedPeriodMode): string {
  return day.slice(0, PERIOD_KEY_LENGTH[mode]);
}

export function bucketKeyOf(day: string, mode: WatchPeriodMode): string {
  if (mode === WATCH_PERIOD.MONTH) return day;
  return periodKeyOf(day, mode === WATCH_PERIOD.YEAR ? WATCH_PERIOD.MONTH : WATCH_PERIOD.YEAR);
}

export function daysInMonth(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return daysInCalendarMonth(year, month);
}

export function previousPeriodKey(key: string): string {
  const [year, month] = key.split('-').map(Number);
  if (key.length === YEAR_LENGTH) return padded(year - 1, YEAR_LENGTH);
  return month === 1
    ? `${padded(year - 1, YEAR_LENGTH)}-${MONTHS_PER_YEAR}`
    : `${padded(year, YEAR_LENGTH)}-${padded(month - 1, 2)}`;
}

export function bucketKeysOfMonth(monthKey: string): string[] {
  return range(1, daysInMonth(monthKey)).map((day) => `${monthKey}-${padded(day, 2)}`);
}

export function bucketKeysOfYear(yearKey: string): string[] {
  return range(1, MONTHS_PER_YEAR).map((month) => `${yearKey}-${padded(month, 2)}`);
}

export function yearKeysBetween(firstYear: string, lastYear: string): string[] {
  return range(Number(firstYear), Number(lastYear)).map((year) => padded(year, YEAR_LENGTH));
}

export function comparisonWindow(key: string, today: string): ComparisonWindow {
  const previousKey = previousPeriodKey(key);
  const isMonth = key.length === MONTH_LENGTH;
  const lastMonth = isMonth ? previousKey : `${previousKey}-${MONTHS_PER_YEAR}`;
  const firstMonth = isMonth ? previousKey : `${previousKey}-01`;
  const lastDay = lastDayOf(lastMonth);
  const sameDay = today.startsWith(key) ? sameDayInPeriod(previousKey, today) : lastDay;
  return {
    key: previousKey,
    basis: sameDay === lastDay ? COMPARISON_BASIS.WHOLE : COMPARISON_BASIS.SAME_DAYS,
    firstDay: `${firstMonth}-01`,
    lastDay: sameDay,
  };
}

function sameDayInPeriod(periodKey: string, today: string): string {
  const monthKey = `${periodKey}${today.slice(periodKey.length, MONTH_LENGTH)}`;
  const day = Number(today.slice(MONTH_LENGTH + 1));
  return `${monthKey}-${padded(Math.min(day, daysInMonth(monthKey)), 2)}`;
}

function lastDayOf(monthKey: string): string {
  return `${monthKey}-${daysInMonth(monthKey)}`;
}
