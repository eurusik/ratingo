import { MS_PER_DAY, MS_PER_HOUR } from '@/common/constants';
import { addUtcDays } from '@/common/utils/date.util';

import { SPECIALS_SEASON_NUMBER } from './constants/episode-details.constants';
import {
  EPISODE_TEXTS_REFRESH_COOLDOWN_HOURS,
  TMDB_CHANGES_LOOKBACK_HOURS,
  TMDB_CHANGES_MAX_RANGE_DAYS,
} from './constants/episode-texts-refresh.constants';

export interface SeasonChangeFact {
  seasonNumber: number;
  changedAt: Date;
}

const ISO_DATE_LENGTH = 10;

function hoursBefore(now: Date, hours: number): Date {
  return addUtcDays(now, -(hours * MS_PER_HOUR) / MS_PER_DAY);
}

export function tmdbChangesDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function changesLookbackStart(now: Date): Date {
  return hoursBefore(now, TMDB_CHANGES_LOOKBACK_HOURS);
}

export function isEpisodeTextsRefreshDue(syncedAt: Date | null, now: Date): boolean {
  return !syncedAt || syncedAt <= hoursBefore(now, EPISODE_TEXTS_REFRESH_COOLDOWN_HOURS);
}

export function episodeTextsChangedSince(syncedAt: Date | null, now: Date): Date {
  if (!syncedAt) return changesLookbackStart(now);
  const oldestKept = addUtcDays(now, -TMDB_CHANGES_MAX_RANGE_DAYS);
  return syncedAt > oldestKept ? syncedAt : oldestKept;
}

export function seasonsChangedSince(changes: readonly SeasonChangeFact[], since: Date): number[] {
  const seasons = changes
    .filter(
      ({ seasonNumber, changedAt }) =>
        seasonNumber > SPECIALS_SEASON_NUMBER && changedAt.getTime() > since.getTime(),
    )
    .map(({ seasonNumber }) => seasonNumber);
  return [...new Set(seasons)].sort((a, b) => a - b);
}
