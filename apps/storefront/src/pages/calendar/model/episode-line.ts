import { episodeCode } from '@/entities/episode';
import type { CalendarEpisode } from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { kyivHour } from './calendar-dates';
import { formatReleaseTime } from './calendar-format';

const MORNING_ENDS_AT_HOUR = 7;

export function isMorningRelease(instant: string): boolean {
  return kyivHour(instant) < MORNING_ENDS_AT_HOUR;
}

export function calendarEpisodeCode(episode: CalendarEpisode, dict: Dictionary): string {
  return episodeCode({ seasonNumber: episode.seasonNumber, number: episode.episodeNumber }, dict);
}

export function episodeReleaseTime(
  episode: Pick<CalendarEpisode, 'airDate' | 'airDateDayOnly'>,
  dict: Dictionary,
  locale: Locale,
): string | undefined {
  if (episode.airDateDayOnly) return undefined;
  if (isMorningRelease(episode.airDate)) return dict.calendar.releaseMorning;
  return interpolate(dict.calendar.releaseAt, {
    time: formatReleaseTime(locale, episode.airDate),
  });
}
