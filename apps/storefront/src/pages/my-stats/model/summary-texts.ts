import { formatWatchTime } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { formatCount, interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { comparedPeriod } from './period-names';

type StatsTexts = Dictionary['stats'];

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const ROUNDED_FROM_MINUTES = 10 * MINUTES_PER_HOUR;
const SAME_WITHIN_MINUTES = 15;

const inHours = (minutes: number) => Math.round(minutes / MINUTES_PER_HOUR);

export function shownEpisodeMinutes({ minutes, movies, episodes }: WatchStats['totals']): number {
  const areRounded = Math.min(movies.minutes, episodes.minutes) >= ROUNDED_FROM_MINUTES;
  return areRounded
    ? (inHours(minutes) - inHours(movies.minutes)) * MINUTES_PER_HOUR
    : episodes.minutes;
}

export function summaryNote(
  { totals, comparison, period }: WatchStats,
  texts: StatsTexts,
  locale: Locale,
): string | undefined {
  if (period.mode === 'all') {
    const days = Math.round(totals.minutes / MINUTES_PER_DAY);
    return days > 0 ? formatCount(days, texts.wholeDays, locale) : undefined;
  }
  if (!comparison) return undefined;
  const difference = totals.minutes - comparison.minutes;
  const compared = comparedPeriod(comparison, texts, locale);
  if (Math.abs(difference) < SAME_WITHIN_MINUTES) {
    return interpolate(texts.comparison.same, { period: compared });
  }
  return interpolate(difference > 0 ? texts.comparison.more : texts.comparison.less, {
    time: formatWatchTime(Math.abs(difference), texts.time, locale),
    period: compared,
  });
}
