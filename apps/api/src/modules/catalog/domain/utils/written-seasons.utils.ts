import type {
  EpisodePlace,
  NormalizedMedia,
  NormalizedSeason,
  RenumberedEpisode,
  WrittenSeasons,
} from '@/modules/shared/contracts';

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

export function toWrittenSeasons(details: NormalizedMedia['details']): WrittenSeasons | null {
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
    completeSeasons: seasons.filter(isSentWithEpisodes).map((season) => season.number),
    onlySeasonsLeft: coversAllSeasons(seasons, totalSeasons)
      ? seasons.map((season) => season.number)
      : null,
  };
}
