import { formatWatchTime } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { formatCount, interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { dayName, monthName, monthTick } from './period-names';

type StatsTexts = Dictionary['stats'];
type Bucket = WatchStats['buckets'][number];
type Titles = ReadonlyMap<string, WatchStats['titles'][number]['media']>;

const LABELLED_DAYS = new Set([1, 8, 15, 22, 29]);
const YEAR_LABELS = 6;

export interface ChartBar {
  key: string;
  name: string;
  tick?: string;
  minutes: number;
  hasViews: boolean;
  time: string;
  details: string;
}

function viewCounts({ movies, episodes }: Bucket, texts: StatsTexts, locale: Locale): string {
  return [
    movies > 0 && formatCount(movies, texts.movieCount, locale),
    episodes > 0 && formatCount(episodes, texts.episodeCount, locale),
  ]
    .filter(Boolean)
    .join(' · ');
}

function dayDetails(bucket: Bucket, titles: Titles, texts: StatsTexts, locale: Locale): string {
  const named = bucket.titles.flatMap(({ mediaItemId, count }) => {
    const media = titles.get(mediaItemId);
    if (!media) return [];
    return media.type === 'show'
      ? `${media.title}, ${formatCount(count, texts.episodeCount, locale)}`
      : media.title;
  });
  return named.length > 0 ? named.join(' · ') : viewCounts(bucket, texts, locale);
}

function barTime(bucket: Bucket, texts: StatsTexts, locale: Locale): string {
  if (bucket.movies + bucket.episodes === 0) return texts.chart.noViews;
  if (bucket.minutes === 0) return texts.chart.noTime;
  return formatWatchTime(bucket.minutes, texts.time, locale);
}

function barLabels(stats: WatchStats, locale: Locale) {
  const { mode } = stats.period;
  if (mode === 'month') {
    return ({ key }: Bucket) => {
      const day = Number(key.slice('YYYY-MM-'.length));
      return {
        name: dayName(key, locale),
        tick: LABELLED_DAYS.has(day) ? String(day) : undefined,
      };
    };
  }
  if (mode === 'year') {
    return ({ key }: Bucket) => ({
      name: monthName(key, locale),
      tick: monthTick(key, locale),
    });
  }
  const labelEvery = Math.ceil(stats.buckets.length / YEAR_LABELS);
  return ({ key }: Bucket, index: number) => ({
    name: key,
    tick: (stats.buckets.length - 1 - index) % labelEvery === 0 ? key : undefined,
  });
}

export function chartBars(stats: WatchStats, texts: StatsTexts, locale: Locale): ChartBar[] {
  const titles: Titles = new Map(stats.titles.map(({ media }) => [media.id, media]));
  const labelsOf = barLabels(stats, locale);
  return stats.buckets.map((bucket, index) => ({
    key: bucket.key,
    ...labelsOf(bucket, index),
    minutes: bucket.minutes,
    hasViews: bucket.movies + bucket.episodes > 0,
    time: barTime(bucket, texts, locale),
    details: dayDetails(bucket, titles, texts, locale),
  }));
}

export function longestBar(bars: readonly ChartBar[]): ChartBar | undefined {
  return bars.reduce<ChartBar | undefined>(
    (best, bar) => (bar.minutes > (best?.minutes ?? 0) ? bar : best),
    undefined,
  );
}

export function longestBarText(
  stats: WatchStats,
  longest: ChartBar | undefined,
  texts: StatsTexts,
): string {
  if (longest) {
    return interpolate(texts.chart.most, { name: longest.name, time: longest.time });
  }
  if (stats.offChartMinutes === 0) return texts.chart.allUntimed;
  return stats.period.mode === 'month' ? texts.chart.allAtOnce : texts.chart.allUndated;
}
