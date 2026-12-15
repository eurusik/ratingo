import { MS_PER_DAY } from '@/common/constants';
import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import {
  MAX_PAIRED_AIR_DATE_GAP_DAYS,
  SPECIALS_SEASON_NUMBER,
  TMDB_AIR_DATE_SETTLE_DAYS,
  TRUSTED_TMDB_TAIL_EPISODES,
} from './constants/episode-details.constants';
import { hasSegmentTitles, pairTmdbEpisodes } from './episode-pairing';
import { type EpisodeDetails } from './models/episode-details.model';
import {
  type EpisodesBySeason,
  type MergeableEpisode,
  type TmdbSeasonEpisodes,
} from './models/episode-sources.model';
import { type NormalizedEpisode, type NormalizedSeason } from './models/normalized-media.model';

const TMDB_AIR_DATE_SETTLE_MS = TMDB_AIR_DATE_SETTLE_DAYS * MS_PER_DAY;
const SAME_AIRING_GAP_MS = MAX_PAIRED_AIR_DATE_GAP_DAYS * MS_PER_DAY;

function settledTmdbAirDate(airDate: Date | null | undefined, nowMs: number): Date | null {
  return airDate && airDate.getTime() + TMDB_AIR_DATE_SETTLE_MS <= nowMs ? airDate : null;
}

export function withTmdbDetails<Title extends string | null>(
  episode: MergeableEpisode<Title>,
  tmdb: NormalizedEpisode,
  nowMs: number,
): EpisodeDetails & { title: string | Title } {
  return {
    title: pickUkrainianEpisodeTitle(tmdb.title) ?? episode.title,
    overview: pickUkrainianText(tmdb.overview) ?? episode.overview ?? null,
    airDate: episode.airDate ?? settledTmdbAirDate(tmdb.airDate, nowMs),
    runtime: episode.runtime ?? tmdb.runtime ?? null,
    stillPath: episode.stillPath ?? tmdb.stillPath ?? null,
    rating: episode.rating ?? tmdb.rating ?? null,
  };
}

function withTmdbTwin(
  episode: NormalizedEpisode,
  twin: NormalizedEpisode,
  nowMs: number,
): NormalizedEpisode {
  return {
    ...episode,
    ...withTmdbDetails(episode, twin, nowMs),
    airDateDayOnly: episode.airDate ? episode.airDateDayOnly : twin.airDateDayOnly,
  };
}

export function mergeTmdbEpisodeDetails(
  seasons: readonly NormalizedSeason[],
  tmdb: TmdbSeasonEpisodes,
  nowMs: number,
): NormalizedSeason[] {
  return seasons.map((season) => {
    const pairs = pairTmdbEpisodes(season.number, season.episodes, tmdb);
    if (pairs.size === 0) return season;

    return {
      ...season,
      episodes: season.episodes.map((episode) => {
        const twin = pairs.get(episode.number);
        return twin ? withTmdbTwin(episode, twin, nowMs) : episode;
      }),
    };
  });
}

function earliestAirDate(episodes: readonly NormalizedEpisode[]): Date | null {
  return episodes.reduce<Date | null>(
    (earliest, { airDate }) => (airDate && (!earliest || airDate < earliest) ? airDate : earliest),
    null,
  );
}

export function fillSeasonAirDates(seasons: readonly NormalizedSeason[]): NormalizedSeason[] {
  return seasons.map((season) => {
    if (season.airDate) return season;
    const firstAired = earliestAirDate(season.episodes);
    return firstAired ? { ...season, airDate: firstAired } : season;
  });
}

export function latestAiredDate(seasons: readonly NormalizedSeason[], nowMs: number): Date | null {
  return seasons
    .filter((season) => season.number > SPECIALS_SEASON_NUMBER)
    .flatMap((season) => season.episodes)
    .reduce<Date | null>(
      (latest, { airDate }) =>
        airDate && airDate.getTime() <= nowMs && (!latest || airDate > latest) ? airDate : latest,
      null,
    );
}

function airTimes(episodes: readonly NormalizedEpisode[]): number[] {
  return episodes.flatMap(({ airDate }) => (airDate ? [airDate.getTime()] : []));
}

function tmdbTail(
  season: NormalizedSeason,
  tmdbEpisodes: readonly NormalizedEpisode[],
  otherSeasonsAirTimes: readonly number[],
): NormalizedEpisode[] {
  if (tmdbEpisodes.length <= season.episodes.length) return [];
  const lastNumber = Math.max(...season.episodes.map(({ number }) => number));
  const listedAirTimes = airTimes(season.episodes);
  if (listedAirTimes.length === 0) return [];
  const lastListedAirTime = Math.max(...listedAirTimes);

  const tail = tmdbEpisodes.filter(({ number, airDate }) => {
    if (number <= lastNumber || !airDate) return false;
    const airTime = airDate.getTime();
    return (
      airTime >= lastListedAirTime &&
      otherSeasonsAirTimes.every((other) => Math.abs(other - airTime) > SAME_AIRING_GAP_MS)
    );
  });
  const largestTrustedTail = Math.max(season.episodes.length, TRUSTED_TMDB_TAIL_EPISODES);
  return tail.length <= largestTrustedTail ? tail : [];
}

export interface TailedSeasons {
  seasons: NormalizedSeason[];
  appended: number;
}

export function appendTmdbTails(
  seasons: readonly NormalizedSeason[],
  localized: EpisodesBySeason,
): TailedSeasons {
  let appended = 0;
  const tailed = seasons.map((season) => {
    if (
      season.number <= SPECIALS_SEASON_NUMBER ||
      season.episodes.length === 0 ||
      hasSegmentTitles(season.episodes)
    ) {
      return season;
    }
    const otherSeasonsAirTimes = airTimes(
      seasons
        .filter(({ number }) => number > SPECIALS_SEASON_NUMBER && number !== season.number)
        .flatMap(({ episodes }) => episodes),
    );
    const tail = tmdbTail(season, localized.get(season.number) ?? [], otherSeasonsAirTimes);
    if (tail.length === 0) return season;

    appended += tail.length;
    const episodes = [...season.episodes, ...tail];
    return {
      ...season,
      episodes,
      episodeCount: Math.max(season.episodeCount ?? 0, episodes.length),
    };
  });
  return { seasons: tailed, appended };
}

export function regularEpisodeTotal(seasons: readonly NormalizedSeason[]): number {
  return seasons
    .filter(({ number }) => number > SPECIALS_SEASON_NUMBER)
    .reduce((sum, { episodeCount }) => sum + (episodeCount ?? 0), 0);
}
