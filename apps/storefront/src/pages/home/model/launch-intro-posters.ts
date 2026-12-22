import type { UpNextItem } from '@/shared/api';
import { launchPosterUrl } from '@/shared/config';
import { LAUNCH_INTRO_MAX_POSTERS } from '@/shared/lib';

function timeOf(date: string | null): number {
  return date ? Date.parse(date) : 0;
}

function latestWatched(shows: readonly UpNextItem[]): UpNextItem | undefined {
  return shows.reduce<UpNextItem | undefined>(
    (latest, show) =>
      !latest || timeOf(show.lastWatchedAt) > timeOf(latest.lastWatchedAt) ? show : latest,
    undefined,
  );
}

function soonestToAir(shows: readonly UpNextItem[], now: number): UpNextItem | undefined {
  return shows
    .filter((show) => timeOf(show.nextAirDate) > now)
    .sort((a, b) => timeOf(a.nextAirDate) - timeOf(b.nextAirDate))[0];
}

function posterOf(show: UpNextItem | undefined): string | undefined {
  return launchPosterUrl(show?.mediaSummary.poster?.medium);
}

export function pickLaunchIntroPosters(
  shows: readonly UpNextItem[],
  popularPosters: readonly string[],
  now: number,
): string[] {
  const withPoster = shows.filter((show) => show.mediaSummary.poster);
  const first = latestWatched(withPoster);
  const last = soonestToAir(
    withPoster.filter((show) => show !== first),
    now,
  );
  const opening = posterOf(first);
  const closing = posterOf(last);
  const between = [
    ...withPoster.map(posterOf),
    ...popularPosters.map((url) => launchPosterUrl(url)),
  ].filter((url) => url !== closing);
  const leading = [...new Set([opening, ...between])].filter((url) => url !== undefined);

  return closing
    ? [...leading.slice(0, LAUNCH_INTRO_MAX_POSTERS - 1), closing]
    : leading.slice(0, LAUNCH_INTRO_MAX_POSTERS);
}
