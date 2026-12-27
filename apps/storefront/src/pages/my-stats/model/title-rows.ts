import { mediaIdentity } from '@/entities/media';
import type { WatchStats } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import {
  formatCount,
  formatNumber,
  interpolate,
  type Dictionary,
  type Locale,
} from '@/shared/i18n';
import { yearFromDate } from '@/shared/lib';

type PeriodTitle = WatchStats['titles'][number];
type Media = PeriodTitle['media'];

export interface TitleRow {
  id: string;
  href: string;
  title: string;
  imageUrl?: string;
  identity: string;
  minutes: number;
}

export function mediaRow(media: Media, dict: Dictionary) {
  const identity = mediaIdentity({ type: media.type, year: yearFromDate(media.releaseDate) }, dict);
  return {
    id: media.id,
    href: mediaRoute(media.type, media.slug),
    title: media.title,
    imageUrl: media.poster?.medium,
    identity,
  };
}

function watchedCount({ media, count }: PeriodTitle, dict: Dictionary, locale: Locale) {
  if (media.type === 'show') return formatCount(count, dict.stats.episodeCount, locale);
  return count > 1 && formatCount(count, dict.stats.viewingCount, locale);
}

function markedAtOnce(
  { count, atOnceCount }: PeriodTitle,
  texts: Dictionary['stats'],
  locale: Locale,
) {
  if (atOnceCount === 0) return undefined;
  if (atOnceCount === count) return texts.allAtOnce;
  return interpolate(texts.someAtOnce, { count: formatNumber(locale, atOnceCount) });
}

export function titleRow(title: PeriodTitle, dict: Dictionary, locale: Locale): TitleRow {
  const row = mediaRow(title.media, dict);
  const identity = [
    title.media.type === 'show' ? dict.media.type.show : row.identity,
    watchedCount(title, dict, locale),
    title.isRepeat && dict.stats.repeat,
    markedAtOnce(title, dict.stats, locale),
  ];
  return { ...row, identity: identity.filter(Boolean).join(' · '), minutes: title.minutes };
}

export function titlesOfPeriod({ period, titles }: WatchStats): PeriodTitle[] {
  return period.mode === 'month' ? titles : titles.map((title) => ({ ...title, atOnceCount: 0 }));
}

export function titlesOfDay(stats: WatchStats, day: string): PeriodTitle[] {
  const known = new Map(stats.titles.map(({ media }) => [media.id, media]));
  const bucket = stats.buckets.find(({ key }) => key === day);
  return (bucket?.titles ?? []).flatMap(({ mediaItemId, ...watched }) => {
    const media = known.get(mediaItemId);
    return media ? [{ media, ...watched, atOnceCount: 0 }] : [];
  });
}
