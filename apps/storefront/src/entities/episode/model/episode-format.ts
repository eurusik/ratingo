import { pluralize } from '@ratingo/web-core/lib';
import { SERVICE_TIME_ZONE } from '@/shared/config';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { shownOriginalTitle } from '@/shared/lib';
import type { Episode, Season } from './season';

const airDateFormats = new Map<Locale, Intl.DateTimeFormat>();

function airDateFormat(locale: Locale): Intl.DateTimeFormat {
  let format = airDateFormats.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      timeZone: SERVICE_TIME_ZONE,
    });
    airDateFormats.set(locale, format);
  }
  return format;
}

export function formatAirDate(locale: Locale, airDate: string): string | undefined {
  const date = new Date(airDate);
  return Number.isNaN(date.getTime()) ? undefined : airDateFormat(locale).format(date);
}

export function formatShortAirDate(locale: string, airDate: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: SERVICE_TIME_ZONE,
  }).format(new Date(airDate));
}

export function countEpisodes(count: number, dict: Dictionary, locale: Locale): string {
  return interpolate(pluralize(count, dict.details.episodes, locale), { count });
}

export function episodeTitle(episode: Episode, dict: Dictionary): string {
  return episode.title ?? interpolate(dict.episodes.untitled, { number: episode.number });
}

export function episodeOriginalTitle(episode: Episode, locale: Locale): string | undefined {
  return shownOriginalTitle(episode.title ?? '', episode.originalTitle, locale);
}

export function seasonName(season: Season, dict: Dictionary): string {
  return season.name ?? interpolate(dict.episodes.season, { number: season.number });
}

function airDateLabel(episode: Episode, dict: Dictionary, locale: Locale): string {
  const date = episode.airDate ? formatAirDate(locale, episode.airDate) : undefined;
  return date ?? dict.episodes.dateUnknown;
}

function runtimeLabel(episode: Episode, dict: Dictionary): string | undefined {
  if (episode.runtimeMinutes === undefined) return undefined;
  return interpolate(dict.details.runtime.minutes, { minutes: episode.runtimeMinutes });
}

function joinMeta(parts: readonly (string | undefined)[]): string {
  return parts.filter(Boolean).join(' · ');
}

export function episodeMeta(
  episode: Episode,
  isAired: boolean,
  dict: Dictionary,
  locale: Locale,
): string {
  const date = isAired ? undefined : airDateLabel(episode, dict, locale);
  return joinMeta([date, runtimeLabel(episode, dict)]);
}

export function episodeFullMeta(episode: Episode, dict: Dictionary, locale: Locale): string {
  return joinMeta([airDateLabel(episode, dict, locale), runtimeLabel(episode, dict)]);
}

export function typicalRuntime(seasons: readonly Season[]): number | undefined {
  const runtimes = seasons
    .flatMap((season) => season.episodes)
    .flatMap((episode) => (episode.runtimeMinutes === undefined ? [] : [episode.runtimeMinutes]))
    .sort((left, right) => left - right);
  return runtimes.length === 0 ? undefined : runtimes[Math.floor(runtimes.length / 2)];
}
