import { MS_PER_DAY } from '@/common/constants';

export const EPISODE_DAY_TIME_ZONE = 'Europe/Kyiv';

export const AIRED_FROM_DESCRIPTION =
  'Moment the episode counts as aired: the exact air time, or midnight in Kyiv of the air day when the source gave no time';

const HALF_DAY_MS = MS_PER_DAY / 2;

export interface EpisodeAirDate {
  airDate: Date | null;
  airDateDayOnly: boolean | null;
}

const zonedClock = new Intl.DateTimeFormat('en-US', {
  timeZone: EPISODE_DAY_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

function zonedTimeAsUtcMs(instantMs: number): number {
  const parts = new Map(
    zonedClock.formatToParts(instantMs).map(({ type, value }) => [type, Number(value)]),
  );
  const read = (type: Intl.DateTimeFormatPartTypes): number => parts.get(type) ?? 0;
  return Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'));
}

export function startOfEpisodeDay(instant: Date): Date {
  const zonedMs = zonedTimeAsUtcMs(instant.getTime());
  const utcMidnightMs = Math.floor(zonedMs / MS_PER_DAY) * MS_PER_DAY;
  const zoneOffsetMs = zonedTimeAsUtcMs(utcMidnightMs) - utcMidnightMs;
  return new Date(utcMidnightMs - zoneOffsetMs);
}

export function startOfNextEpisodeDay(instant: Date): Date {
  return startOfEpisodeDay(
    new Date(startOfEpisodeDay(instant).getTime() + MS_PER_DAY + HALF_DAY_MS),
  );
}

export function episodeAiredFrom({ airDate, airDateDayOnly }: EpisodeAirDate): Date | null {
  return airDate && airDateDayOnly ? startOfEpisodeDay(airDate) : airDate;
}
