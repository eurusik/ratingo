import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import { FILLED_ONCE_AIRED, TMDB_STILL_PATH_PREFIX } from './constants/episode-details.constants';
import { episodeKey } from './episode-key';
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

function isTmdbStill(stillPath: string | null): boolean {
  return stillPath?.startsWith(TMDB_STILL_PATH_PREFIX) ?? false;
}

interface TwinTexts {
  titles: Set<string>;
  overviews: Set<string>;
  stills: Set<string>;
}

function textsOfTwins(twins: ReadonlyMap<string, NormalizedEpisode>): TwinTexts {
  const texts: TwinTexts = { titles: new Set(), overviews: new Set(), stills: new Set() };
  for (const twin of twins.values()) {
    const title = pickUkrainianEpisodeTitle(twin.title);
    const overview = pickUkrainianText(twin.overview);
    if (title) texts.titles.add(title);
    if (overview) texts.overviews.add(overview);
    if (twin.stillPath) texts.stills.add(twin.stillPath);
  }
  return texts;
}

function unpairedDetails(
  episode: StoredEpisode,
  source: TvMazeEpisodeText,
  taken: TwinTexts,
): EpisodeDetails {
  const ownTitle = pickUkrainianEpisodeTitle(episode.title);
  const ownOverview = pickUkrainianText(episode.overview);
  return {
    ...detailsOf(episode),
    title: ownTitle && !taken.titles.has(ownTitle) ? ownTitle : source.title,
    overview:
      ownOverview && !taken.overviews.has(ownOverview) ? ownOverview : (source.overview ?? null),
    stillPath: episode.stillPath && taken.stills.has(episode.stillPath) ? null : episode.stillPath,
  };
}

export function realignedDetailsUpdates(
  stored: readonly StoredEpisode[],
  tvMazeEpisodes: readonly TvMazeEpisodeText[],
  twins: ReadonlyMap<string, NormalizedEpisode>,
  nowMs: number,
): EpisodeDetailsUpdate[] {
  const tvMazeByKey = new Map(tvMazeEpisodes.map((episode) => [episodeKey(episode), episode]));
  const taken = textsOfTwins(twins);
  return stored.flatMap((episode) => {
    const key = episodeKey(episode);
    const source = tvMazeByKey.get(key);
    if (!source) return [];
    const twin = twins.get(key);
    if (!twin) return changeOf(episode, unpairedDetails(episode, source, taken));
    const base: StoredEpisode = {
      ...episode,
      title: source.title,
      overview: source.overview ?? null,
      stillPath: isTmdbStill(episode.stillPath) ? null : episode.stillPath,
    };
    return changeOf(episode, withTmdbDetails(base, twin, nowMs));
  });
}
