import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import { FILLED_ONCE_AIRED, TMDB_STILL_PATH_PREFIX } from './constants/episode-details.constants';
import { episodeKey } from './episode-pair-records';
import { withTmdbDetails } from './episode-sync-merge';
import {
  type EpisodeDetails,
  type EpisodeDetailsUpdate,
  type StoredEpisode,
} from './models/episode-details.model';
import { type TvMazeEpisodeText } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

function hasAired(episode: EpisodeDetails, nowMs: number): boolean {
  return episode.airDate !== null && episode.airDate.getTime() <= nowMs;
}

export function needsTmdbDetails(episode: EpisodeDetails, nowMs: number): boolean {
  return (
    pickUkrainianEpisodeTitle(episode.title) === null ||
    pickUkrainianText(episode.overview) === null ||
    episode.airDate === null ||
    (hasAired(episode, nowMs) && FILLED_ONCE_AIRED.some((field) => episode[field] === null))
  );
}

export function seasonsMissingDetails(stored: readonly StoredEpisode[], nowMs: number): number[] {
  const seasons = stored
    .filter((episode) => needsTmdbDetails(episode, nowMs))
    .map((episode) => episode.seasonNumber);
  return [...new Set(seasons)].sort((a, b) => a - b);
}

function detailsOf(episode: StoredEpisode): EpisodeDetails {
  const { title, overview, airDate, runtime, stillPath, rating } = episode;
  return { title, overview, airDate, runtime, stillPath, rating };
}

function sameDetails(a: EpisodeDetails, b: EpisodeDetails): boolean {
  return (
    a.title === b.title &&
    a.overview === b.overview &&
    a.airDate?.getTime() === b.airDate?.getTime() &&
    a.runtime === b.runtime &&
    a.stillPath === b.stillPath &&
    a.rating === b.rating
  );
}

function changeOf(episode: StoredEpisode, next: EpisodeDetails): EpisodeDetailsUpdate[] {
  const previous = detailsOf(episode);
  return sameDetails(previous, next) ? [] : [{ id: episode.id, next, previous }];
}

export function episodeDetailsUpdates(
  stored: readonly StoredEpisode[],
  twins: ReadonlyMap<string, NormalizedEpisode>,
  nowMs: number,
): EpisodeDetailsUpdate[] {
  return stored.flatMap((episode) => {
    const twin = twins.get(episodeKey(episode));
    return twin ? changeOf(episode, withTmdbDetails(episode, twin, nowMs)) : [];
  });
}

function withoutTmdbStill(stillPath: string | null): string | null {
  return stillPath?.startsWith(TMDB_STILL_PATH_PREFIX) ? null : stillPath;
}

export function realignedDetailsUpdates(
  stored: readonly StoredEpisode[],
  tvMazeEpisodes: readonly TvMazeEpisodeText[],
  twins: ReadonlyMap<string, NormalizedEpisode>,
  nowMs: number,
): EpisodeDetailsUpdate[] {
  const tvMazeByKey = new Map(tvMazeEpisodes.map((episode) => [episodeKey(episode), episode]));
  return stored.flatMap((episode) => {
    const key = episodeKey(episode);
    const source = tvMazeByKey.get(key);
    if (episode.tmdbId !== null || !source) return [];
    const base: StoredEpisode = {
      ...episode,
      title: source.title,
      overview: source.overview ?? null,
      stillPath: withoutTmdbStill(episode.stillPath),
    };
    const twin = twins.get(key);
    return changeOf(episode, twin ? withTmdbDetails(base, twin, nowMs) : detailsOf(base));
  });
}
