import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import { SPECIALS_SEASON_NUMBER } from './constants/episode-details.constants';
import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type AlignedPair,
  type EpisodeKey,
  type EpisodePairRecord,
} from './models/episode-alignment.model';
import { type StoredEpisode } from './models/episode-details.model';
import { type EpisodesBySeason, type TvMazeEpisodeText } from './models/episode-sources.model';
import { type NormalizedEpisode, type NormalizedSeason } from './models/normalized-media.model';

const SEGMENT_SEPARATOR = ' / ';
const JOINED_OVERVIEW_SEPARATOR = '\n\n';
const TMDB_IDS_SEPARATOR = ',';

export function episodeKey({ seasonNumber, number }: EpisodeKey): string {
  return `${seasonNumber}:${number}`;
}

export function pairRecordsOf(
  pairs: readonly AlignedPair<AlignableEpisode, AlignableTmdbEpisode>[],
): EpisodePairRecord[] {
  return pairs.flatMap(({ ours, tmdb, method, confidence }) =>
    ours.flatMap((episode) =>
      tmdb.map((twin, part) => ({
        seasonNumber: episode.season,
        number: episode.number,
        tmdbEpisodeId: twin.tmdbEpisodeId,
        tmdbSeason: twin.season,
        tmdbNumber: twin.number,
        part,
        method,
        confidence,
      })),
    ),
  );
}

function recordsByEpisode(records: readonly EpisodePairRecord[]): Map<string, EpisodePairRecord[]> {
  const byEpisode = new Map<string, EpisodePairRecord[]>();
  for (const record of records) {
    const key = episodeKey(record);
    byEpisode.set(key, [...(byEpisode.get(key) ?? []), record]);
  }
  for (const parts of byEpisode.values()) parts.sort((a, b) => a.part - b.part);
  return byEpisode;
}

function joinedIfAll(texts: readonly (string | null)[], separator: string): string | null {
  return texts.every((text) => text !== null) ? texts.join(separator) : null;
}

function sumIfAll(values: readonly (number | null | undefined)[]): number | null {
  return values.every((value): value is number => typeof value === 'number')
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}

export function combinedSegments(segments: readonly NormalizedEpisode[]): NormalizedEpisode {
  const [first] = segments;
  return {
    ...first,
    title:
      joinedIfAll(
        segments.map(({ title }) => pickUkrainianEpisodeTitle(title)),
        SEGMENT_SEPARATOR,
      ) ?? '',
    overview: joinedIfAll(
      segments.map(({ overview }) => pickUkrainianText(overview)),
      JOINED_OVERVIEW_SEPARATOR,
    ),
    runtime: sumIfAll(segments.map(({ runtime }) => runtime)),
    stillPath: segments.find(({ stillPath }) => stillPath)?.stillPath ?? null,
  };
}

function tmdbEpisodesById(localized: EpisodesBySeason): Map<number, NormalizedEpisode> {
  const byId = new Map<number, NormalizedEpisode>();
  for (const episodes of localized.values()) {
    for (const episode of episodes)
      if (episode.tmdbId !== undefined) byId.set(episode.tmdbId, episode);
  }
  return byId;
}

export function twinsByEpisode(
  records: readonly EpisodePairRecord[],
  localized: EpisodesBySeason,
): Map<string, NormalizedEpisode> {
  const byId = tmdbEpisodesById(localized);
  const twins = new Map<string, NormalizedEpisode>();
  for (const [key, parts] of recordsByEpisode(records)) {
    const segments = parts.map(({ tmdbEpisodeId }) => byId.get(tmdbEpisodeId));
    if (!segments.every((segment): segment is NormalizedEpisode => segment !== undefined)) continue;
    twins.set(key, segments.length === 1 ? segments[0] : combinedSegments(segments));
  }
  return twins;
}

function twinIdsByEpisode(records: readonly EpisodePairRecord[]): Map<string, string> {
  return new Map(
    [...recordsByEpisode(records)].map(([key, parts]) => [
      key,
      parts.map(({ tmdbEpisodeId }) => tmdbEpisodeId).join(TMDB_IDS_SEPARATOR),
    ]),
  );
}

export function changedEpisodeKeys(
  previous: readonly EpisodePairRecord[],
  next: readonly EpisodePairRecord[],
): Set<string> {
  const nextIds = twinIdsByEpisode(next);
  return new Set(
    [...twinIdsByEpisode(previous)]
      .filter(([key, ids]) => nextIds.get(key) !== ids)
      .map(([key]) => key),
  );
}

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

export interface AlignmentCoverage {
  aired: number;
  paired: number;
}

export function alignmentCoverage(
  ours: readonly AlignableEpisode[],
  records: readonly EpisodePairRecord[],
  nowMs: number,
): AlignmentCoverage {
  const pairedKeys = new Set(records.map(episodeKey));
  const aired = ours.filter(({ airDate }) => airDate && airDate.getTime() <= nowMs);
  return {
    aired: aired.length,
    paired: aired.filter(({ season, number }) =>
      pairedKeys.has(episodeKey({ seasonNumber: season, number })),
    ).length,
  };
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

export function alignableTvMazeTexts(
  stored: readonly StoredEpisode[],
  tvMazeEpisodes: readonly TvMazeEpisodeText[],
): AlignableEpisode[] {
  const tvMazeByKey = new Map(tvMazeEpisodes.map((episode) => [episodeKey(episode), episode]));
  return alignableStoredEpisodes(stored).map((episode) => {
    const source = tvMazeByKey.get(
      episodeKey({ seasonNumber: episode.season, number: episode.number }),
    );
    return source ? { ...episode, titles: [source.title] } : episode;
  });
}
