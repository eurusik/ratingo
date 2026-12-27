import { SPECIALS_SEASON_NUMBER } from '../domain/constants/episode-progress.constants';
import { type ImportedEpisode } from '../domain/constants/import.constants';
import { importedWatchTimeMs } from '../domain/policies/imported-watch-time.policy';

export function parsedTimeMs(iso: string | undefined): number | null {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(ms) ? null : ms;
}

export function importedViewingTime(
  episodes: readonly ImportedEpisode[] | null | undefined,
  now: Date,
): Date | null {
  const latestMs = (episodes ?? [])
    .filter(({ season }) => season !== SPECIALS_SEASON_NUMBER)
    .map(({ watchedAt }) => parsedTimeMs(watchedAt))
    .filter((ms) => ms !== null)
    .reduce<number | null>((latest, ms) => Math.max(latest ?? ms, ms), null);
  const viewingMs = importedWatchTimeMs(latestMs, null, now.getTime());
  return viewingMs === null ? null : new Date(viewingMs);
}
