import { inWatchPeriod } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { isYearKey, yearOf } from './stats-period';

type StatsTexts = Dictionary['stats'];

const TICK_LETTERS = 3;

function firstDayOf(monthKey: string): Date {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

export function monthName(monthKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { month: 'long' }).format(firstDayOf(monthKey));
}

export function monthTick(monthKey: string, locale: Locale): string {
  return capitalizeFirst(monthName(monthKey, locale).slice(0, TICK_LETTERS), locale);
}

export function dayName(dayKey: string, locale: Locale): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(
    new Date(year, month - 1, day),
  );
}

function monthOfDate(monthKey: string, locale: Locale): string {
  const parts = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).formatToParts(
    firstDayOf(monthKey),
  );
  return parts.find(({ type }) => type === 'month')?.value ?? monthName(monthKey, locale);
}

function isThisYear(key: string, now: number): boolean {
  return yearOf(key) === String(new Date(now).getFullYear());
}

export function monthTitle(monthKey: string, now: number, locale: Locale): string {
  const month = monthName(monthKey, locale);
  return isThisYear(monthKey, now) ? month : `${month} ${yearOf(monthKey)}`;
}

export function periodTitle(key: string, now: number, locale: Locale): string {
  return isYearKey(key) ? key : capitalizeFirst(monthTitle(key, now, locale), locale);
}

export function shownPeriodTitle(
  stats: WatchStats,
  now: number,
  texts: StatsTexts,
  locale: Locale,
): string {
  const { key } = stats.period;
  if (key !== null) return periodTitle(key, now, locale);
  const firstYear = stats.buckets.at(0)?.key;
  return firstYear ? interpolate(texts.sinceYear, { year: firstYear }) : texts.mode.all;
}

export function comparedPeriod(
  { key, basis }: NonNullable<WatchStats['comparison']>,
  texts: StatsTexts,
  locale: Locale,
): string {
  if (basis === 'whole') return inWatchPeriod(key, firstDayOf(key).getTime(), texts);
  return isYearKey(key)
    ? interpolate(texts.sameDaysOfYear, { year: key })
    : interpolate(texts.sameDaysOfMonth, { month: monthOfDate(key, locale) });
}
