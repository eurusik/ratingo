import { MS_PER_DAY } from '@/common/constants';
import { pickSourceEpisodeTitle } from '@/modules/shared/episode-text';

import {
  ENGLISH_EPISODE_NAME_RETRY_DAYS,
  TVMAZE_NAME_MATCH_YEAR_TOLERANCE,
} from './constants/episode-details.constants';
import {
  type EpisodeMissingOriginalTitle,
  type OriginalTitleFill,
  type StoredEpisodeOriginal,
} from './models/episode-details.model';
import { type EpisodesBySeason } from './models/episode-sources.model';
import { type NormalizedEpisode, type NormalizedSeason } from './models/normalized-media.model';

const ENGLISH_NAME_RETRY_MS = ENGLISH_EPISODE_NAME_RETRY_DAYS * MS_PER_DAY;

export interface SourceEpisodeName {
  seasonNumber: number;
  number: number;
  title: string | null;
}

function episodeKey(seasonNumber: number, number: number): string {
  return `${seasonNumber}-${number}`;
}

function englishTitlesById(english: EpisodesBySeason): Map<number, string> {
  const byId = new Map<number, string>();
  for (const episodes of english.values()) {
    for (const { tmdbId, title } of episodes) {
      const name = pickSourceEpisodeTitle(title);
      if (tmdbId !== undefined && name) byId.set(tmdbId, name);
    }
  }
  return byId;
}

export function seasonsWithTmdbEpisodes(
  episodes: readonly EpisodeMissingOriginalTitle[],
): number[] {
  const seasons = episodes
    .filter(({ tmdbId }) => tmdbId !== null)
    .map(({ seasonNumber }) => seasonNumber);
  return [...new Set(seasons)].sort((a, b) => a - b);
}

export function hasTvMazeEpisodes(episodes: readonly EpisodeMissingOriginalTitle[]): boolean {
  return episodes.some(({ tmdbId }) => tmdbId === null);
}

export function originalTitleFills(
  episodes: readonly EpisodeMissingOriginalTitle[],
  tvMaze: readonly SourceEpisodeName[],
  english: EpisodesBySeason,
): OriginalTitleFill[] {
  const tvMazeByKey = new Map<string, string>();
  for (const { seasonNumber, number, title } of tvMaze) {
    const name = pickSourceEpisodeTitle(title);
    if (name) tvMazeByKey.set(episodeKey(seasonNumber, number), name);
  }
  const englishById = englishTitlesById(english);

  return episodes.flatMap(({ id, seasonNumber, number, tmdbId }) => {
    const originalTitle =
      tmdbId === null ? tvMazeByKey.get(episodeKey(seasonNumber, number)) : englishById.get(tmdbId);
    return originalTitle ? [{ id, originalTitle }] : [];
  });
}

function lacksOriginal(
  episode: NormalizedEpisode,
): episode is NormalizedEpisode & { tmdbId: number } {
  return episode.tmdbId !== undefined && !episode.originalTitle;
}

export function hasTmdbEpisodesWithoutOriginal(seasons: readonly NormalizedSeason[]): boolean {
  return seasons.some(({ episodes }) => episodes.some(lacksOriginal));
}

function withOriginalTitles(
  seasons: readonly NormalizedSeason[],
  titlesById: ReadonlyMap<number, string>,
): NormalizedSeason[] {
  if (titlesById.size === 0) return [...seasons];
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.map((episode) => {
      if (!lacksOriginal(episode)) return episode;
      const originalTitle = titlesById.get(episode.tmdbId);
      return originalTitle ? { ...episode, originalTitle } : episode;
    }),
  }));
}

export function withStoredOriginalTitles(
  seasons: readonly NormalizedSeason[],
  stored: readonly StoredEpisodeOriginal[],
): NormalizedSeason[] {
  const titlesById = new Map<number, string>();
  for (const { tmdbId, originalTitle } of stored) {
    if (originalTitle) titlesById.set(tmdbId, originalTitle);
  }
  return withOriginalTitles(seasons, titlesById);
}

function needsEnglishName(
  episode: NormalizedEpisode,
  storedIds: ReadonlySet<number>,
  nowMs: number,
): boolean {
  if (!lacksOriginal(episode) || !episode.airDate) return false;
  const airedAt = episode.airDate.getTime();
  if (airedAt > nowMs) return false;
  return !storedIds.has(episode.tmdbId) || airedAt >= nowMs - ENGLISH_NAME_RETRY_MS;
}

export function seasonsMissingOriginalTitles(
  seasons: readonly NormalizedSeason[],
  stored: readonly StoredEpisodeOriginal[],
  nowMs: number,
): number[] {
  const storedIds = new Set(stored.map(({ tmdbId }) => tmdbId));
  return seasons
    .filter(({ episodes }) =>
      episodes.some((episode) => needsEnglishName(episode, storedIds, nowMs)),
    )
    .map(({ number }) => number);
}

export function withEnglishOriginalTitles(
  seasons: readonly NormalizedSeason[],
  english: EpisodesBySeason,
): NormalizedSeason[] {
  return withOriginalTitles(seasons, englishTitlesById(english));
}

function earliestAirYear(episodes: readonly { airDate?: Date | null }[]): number | null {
  const earliest = episodes.reduce<Date | null>(
    (first, { airDate }) => (airDate && (!first || airDate < first) ? airDate : first),
    null,
  );
  return earliest ? earliest.getUTCFullYear() : null;
}

export function isTvMazeNameMatch(
  firstAirYear: number | null,
  episodes: readonly { airDate?: Date | null }[],
): boolean {
  const tvMazeYear = earliestAirYear(episodes);
  if (firstAirYear === null || tvMazeYear === null) return false;
  return Math.abs(firstAirYear - tvMazeYear) <= TVMAZE_NAME_MATCH_YEAR_TOLERANCE;
}
