import { ENGLISH_LANGUAGE_CODE, MS_PER_DAY } from '@/common/constants';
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
import { sourceNameLanguage } from './source-name-language';

const ENGLISH_NAME_RETRY_MS = ENGLISH_EPISODE_NAME_RETRY_DAYS * MS_PER_DAY;

interface NamedOriginal {
  originalTitle: string;
  originalTitleLanguage: string | null;
}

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
  showLanguage: string | null,
): OriginalTitleFill[] {
  const tvMazeByKey = new Map<string, string>();
  for (const { seasonNumber, number, title } of tvMaze) {
    const name = pickSourceEpisodeTitle(title);
    if (name) tvMazeByKey.set(episodeKey(seasonNumber, number), name);
  }
  const englishById = englishTitlesById(english);

  return episodes.flatMap(({ id, seasonNumber, number, tmdbId }) => {
    const tvMazeName = tvMazeByKey.get(episodeKey(seasonNumber, number));
    if (tvMazeName) {
      return [
        {
          id,
          originalTitle: tvMazeName,
          originalTitleLanguage: sourceNameLanguage(tvMazeName, showLanguage),
        },
      ];
    }
    const englishName = tmdbId === null ? undefined : englishById.get(tmdbId);
    return englishName
      ? [{ id, originalTitle: englishName, originalTitleLanguage: ENGLISH_LANGUAGE_CODE }]
      : [];
  });
}

export function withSourceTitleLanguage(
  seasons: readonly NormalizedSeason[],
  showLanguage: string | null,
): NormalizedSeason[] {
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.map((episode) =>
      episode.originalTitle && episode.originalTitleLanguage === undefined
        ? {
            ...episode,
            originalTitleLanguage: sourceNameLanguage(episode.originalTitle, showLanguage),
          }
        : episode,
    ),
  }));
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
  originalsById: ReadonlyMap<number, NamedOriginal>,
): NormalizedSeason[] {
  if (originalsById.size === 0) return [...seasons];
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.map((episode) => {
      if (!lacksOriginal(episode)) return episode;
      const original = originalsById.get(episode.tmdbId);
      return original ? { ...episode, ...original } : episode;
    }),
  }));
}

export function withStoredOriginalTitles(
  seasons: readonly NormalizedSeason[],
  stored: readonly StoredEpisodeOriginal[],
): NormalizedSeason[] {
  const originalsById = new Map<number, NamedOriginal>();
  for (const { tmdbId, originalTitle, originalTitleLanguage } of stored) {
    if (originalTitle) originalsById.set(tmdbId, { originalTitle, originalTitleLanguage });
  }
  return withOriginalTitles(seasons, originalsById);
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
  const originalsById = new Map<number, NamedOriginal>();
  for (const [tmdbId, originalTitle] of englishTitlesById(english)) {
    originalsById.set(tmdbId, { originalTitle, originalTitleLanguage: ENGLISH_LANGUAGE_CODE });
  }
  return withOriginalTitles(seasons, originalsById);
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
