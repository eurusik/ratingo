import { SPECIALS_SEASON_NUMBER } from './constants/episode-details.constants';
import { episodeKey } from './episode-key';
import { tmdbEpisodesById } from './episode-twins';
import { type AlignableEpisode, type AlignableTmdbEpisode } from './models/episode-alignment.model';
import { type StoredEpisode } from './models/episode-details.model';
import { type EpisodesBySeason, type TvMazeEpisodeText } from './models/episode-sources.model';
import { type NormalizedSeason } from './models/normalized-media.model';
import { type ScheduledEpisode } from './ports/episode-schedule.port';

export function alignableTmdbEpisodes(
  localized: EpisodesBySeason,
  english: EpisodesBySeason,
): AlignableTmdbEpisode[] {
  const englishById = tmdbEpisodesById(english);
  return [...localized].flatMap(([season, episodes]) =>
    season <= SPECIALS_SEASON_NUMBER
      ? []
      : episodes.flatMap((episode) =>
          episode.tmdbId === undefined
            ? []
            : [
                {
                  tmdbEpisodeId: episode.tmdbId,
                  season,
                  number: episode.number,
                  titles: [englishById.get(episode.tmdbId)?.title, episode.title],
                  airDate: episode.airDate,
                  runtime: episode.runtime,
                },
              ],
        ),
  );
}

export function alignableTvMazeEpisodes(seasons: readonly NormalizedSeason[]): AlignableEpisode[] {
  return seasons
    .filter(({ number }) => number > SPECIALS_SEASON_NUMBER)
    .flatMap((season) =>
      season.episodes
        .filter(({ tmdbId }) => tmdbId === undefined)
        .map((episode) => ({
          season: season.number,
          number: episode.number,
          titles: [episode.title],
          airDate: episode.airDate,
          runtime: episode.runtime,
        })),
    );
}

export function alignableScheduledEpisodes(
  episodes: readonly ScheduledEpisode[],
): AlignableEpisode[] {
  return episodes
    .filter(({ seasonNumber }) => seasonNumber > SPECIALS_SEASON_NUMBER)
    .map(({ seasonNumber, number, title, airDate, runtime }) => ({
      season: seasonNumber,
      number,
      titles: [title],
      airDate,
      runtime,
    }));
}

export function alignableStoredEpisodes(stored: readonly StoredEpisode[]): AlignableEpisode[] {
  return stored
    .filter(({ seasonNumber, tmdbId }) => seasonNumber > SPECIALS_SEASON_NUMBER && tmdbId === null)
    .map((episode) => ({
      season: episode.seasonNumber,
      number: episode.number,
      titles: [episode.title],
      airDate: episode.airDate,
      runtime: episode.runtime,
    }));
}

export function storedSeasonNumbers(stored: readonly StoredEpisode[]): number[] {
  return [...new Set(stored.map(({ seasonNumber }) => seasonNumber))].sort((a, b) => a - b);
}

export function alignableTvMazeSchedule(
  tvMazeEpisodes: readonly TvMazeEpisodeText[],
  stored: readonly StoredEpisode[],
): AlignableEpisode[] {
  const storedByKey = new Map(stored.map((episode) => [episodeKey(episode), episode]));
  return tvMazeEpisodes.flatMap((episode) => {
    const match = storedByKey.get(episodeKey(episode));
    if (episode.seasonNumber <= SPECIALS_SEASON_NUMBER || !match) return [];
    return [
      {
        season: episode.seasonNumber,
        number: episode.number,
        titles: [episode.title],
        airDate: episode.airDate ?? null,
        runtime: match.runtime,
      },
    ];
  });
}
