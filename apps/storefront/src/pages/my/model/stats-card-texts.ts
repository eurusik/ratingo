import { formatWatchTime, inWatchPeriod } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { formatCount, interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';

interface StatsCardTexts {
  title: string;
  details: string;
}

export function statsCardTexts(
  stats: WatchStats | undefined,
  now: number,
  texts: Dictionary['stats'],
  locale: Locale,
): StatsCardTexts {
  const key = stats?.period.key;
  if (!stats || !key || stats.totals.minutes === 0) {
    return { title: texts.card.fallbackTitle, details: texts.card.fallbackText };
  }
  const { minutes, movies, episodes } = stats.totals;
  const title = interpolate(texts.card.title, {
    period: inWatchPeriod(key, now, texts),
    time: formatWatchTime(minutes, texts.time, locale),
  });
  return {
    title: capitalizeFirst(title, locale),
    details: [
      movies.count > 0 && formatCount(movies.count, texts.movieCount, locale),
      episodes.count > 0 && formatCount(episodes.count, texts.episodeCount, locale),
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
