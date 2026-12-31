import type {
  EpisodePlace,
  NormalizedMedia,
  NormalizedSeason,
  RenumberedEpisode,
  WrittenSeasons,
} from '@/modules/shared/contracts';
import { episodeAiredFrom } from '@/modules/shared/episode-airing';

export interface UnlistedEpisodesHandling {
  keepsUnlisted: boolean;
}

export function coversAllSeasons(
  seasons: readonly NormalizedSeason[],
  totalSeasons?: number | null,
): boolean {
  const regularSeasonCount = seasons.filter((season) => season.number > 0).length;
  return regularSeasonCount >= (totalSeasons ?? 0);
}

export function isSentWithEpisodes({ episodes }: NormalizedSeason): boolean {
  return episodes.length > 0;
}

function placeKey({ seasonNumber, number }: EpisodePlace): string {
  return `${seasonNumber}:${number}`;
}

export function listedAmong(
  seasons: readonly NormalizedSeason[],
  renumbered: readonly RenumberedEpisode[],
): RenumberedEpisode[] {
  const listed = new Set(
    seasons.flatMap((season) =>
      season.episodes.map(({ number }) => placeKey({ seasonNumber: season.number, number })),
    ),
  );
  return renumbered.filter(({ to }) => listed.has(placeKey(to)));
}

export function placesOutlivingSync(
  seasons: readonly NormalizedSeason[],
  renumbered: readonly RenumberedEpisode[],
): EpisodePlace[] {
  const leftSeasons = new Set(renumbered.map(({ from }) => from.seasonNumber));
  return [
    ...renumbered.map(({ from }) => from),
    ...seasons
      .filter((season) => leftSeasons.has(season.number))
      .flatMap((season) =>
        season.episodes.map(({ number }) => ({ seasonNumber: season.number, number })),
      ),
  ];
}

export function toWrittenSeasons(
  details: NormalizedMedia['details'],
  { keepsUnlisted }: UnlistedEpisodesHandling = { keepsUnlisted: false },
): WrittenSeasons | null {
  if (!details?.seasons?.length) return null;
  const { seasons, totalSeasons } = details;
  return {
    episodes: seasons.flatMap((season) =>
      season.episodes.map(({ number, originalTitle, airDate }) => ({
        seasonNumber: season.number,
        episodeNumber: number,
        originalTitle: originalTitle ?? null,
        airDate: airDate ?? null,
      })),
    ),
    completeSeasons: keepsUnlisted
      ? []
      : seasons.filter(isSentWithEpisodes).map((season) => season.number),
    onlySeasonsLeft:
      !keepsUnlisted && coversAllSeasons(seasons, totalSeasons)
        ? seasons.map((season) => season.number)
        : null,
  };
}

function airedAmong(seasons: readonly NormalizedSeason[], asOf: Date): EpisodePlace[] {
  return seasons.flatMap(({ number: seasonNumber, episodes }) =>
    episodes
      .filter(({ airDate, airDateDayOnly }) => {
        const airedFrom = episodeAiredFrom({
          airDate: airDate ?? null,
          airDateDayOnly: airDateDayOnly ?? null,
        });
        return airedFrom !== null && airedFrom <= asOf;
      })
      .map(({ number }) => ({ seasonNumber, number })),
  );
}

export function losesAiredEpisodes(
  details: NormalizedMedia['details'],
  storedAired: readonly EpisodePlace[],
  asOf: Date,
): boolean {
  const written = toWrittenSeasons(details);
  if (!details?.seasons || !written) return false;
  const { completeSeasons, onlySeasonsLeft } = written;
  const isReplaced = (season: number): boolean =>
    completeSeasons.includes(season) ||
    (onlySeasonsLeft !== null && !onlySeasonsLeft.includes(season));
  const moves = listedAmong(details.seasons, details.renumberedEpisodes ?? []);
  const staying = new Set([
    ...written.episodes.map(({ seasonNumber, episodeNumber }) =>
      placeKey({ seasonNumber, number: episodeNumber }),
    ),
    ...moves.map(({ from }) => placeKey(from)),
  ]);
  const alreadyStored = new Set([
    ...storedAired.map(placeKey),
    ...moves.map(({ to }) => placeKey(to)),
  ]);
  const lost = storedAired.filter(
    (place) => isReplaced(place.seasonNumber) && !staying.has(placeKey(place)),
  );
  const gained = airedAmong(details.seasons, asOf).filter(
    (place) => !alreadyStored.has(placeKey(place)),
  );
  return lost.length > gained.length;
}
