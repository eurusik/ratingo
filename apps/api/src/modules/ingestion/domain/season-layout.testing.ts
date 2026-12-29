import { ShowStatus } from '@/common/enums/show-status.enum';
import { addUtcDays } from '@/common/utils/date.util';

import { alignableScheduledEpisodes, alignableTmdbEpisodes } from './alignable-episodes';
import { alignEpisodes } from './episode-alignment';
import { type NormalizedEpisode } from './models/normalized-media.model';
import { type PlacedEpisode, type SeasonLayoutFacts } from './models/season-layout.model';
import { type ScheduledEpisode } from './ports/episode-schedule.port';

const DAYS_BETWEEN_EPISODES = 7;
const TITLE_LETTER_REPEATS = 4;
const FIRST_TMDB_EPISODE_ID = 10_001;

export interface SeasonSize {
  season: number;
  episodes: number;
  firstEpisode?: number;
}

export interface NumberedAiring {
  season: number;
  number: number;
  ordinal: number;
}

export function numberedAirings(seasons: readonly SeasonSize[]): NumberedAiring[] {
  let next = 1;
  return seasons.flatMap(({ season, episodes, firstEpisode }) => {
    const first = firstEpisode ?? next;
    next = first + episodes;
    return Array.from({ length: episodes }, (_, index) => ({
      season,
      number: index + 1,
      ordinal: first + index,
    }));
  });
}

export function airDateOf(ordinal: number, premiere: Date): Date {
  return addUtcDays(premiere, (ordinal - 1) * DAYS_BETWEEN_EPISODES);
}

function titleOf(ordinal: number): string {
  const letters = [...String(ordinal)].map((digit) => 'abcdefghij'[Number(digit)]).join('');
  return `${letters.repeat(TITLE_LETTER_REPEATS)} chapter`;
}

export function tvMazeSchedule(seasons: readonly SeasonSize[], premiere: Date): ScheduledEpisode[] {
  return numberedAirings(seasons).map(({ season, number, ordinal }) => ({
    seasonNumber: season,
    number,
    title: titleOf(ordinal),
    airDate: airDateOf(ordinal, premiere),
    runtime: 24,
  }));
}

export function tmdbSeasonEpisodes(
  seasons: readonly SeasonSize[],
  premiere: Date,
): Map<number, NormalizedEpisode[]> {
  const bySeason = new Map<number, NormalizedEpisode[]>();
  for (const { season, number, ordinal } of numberedAirings(seasons)) {
    bySeason.set(season, [
      ...(bySeason.get(season) ?? []),
      {
        tmdbId: FIRST_TMDB_EPISODE_ID + ordinal - 1,
        number,
        title: titleOf(ordinal),
        airDate: airDateOf(ordinal, premiere),
        airDateDayOnly: true,
        runtime: 24,
      },
    ]);
  }
  return bySeason;
}

export function placedEpisodes(
  airings: readonly NumberedAiring[],
  premiere: Date,
  watched = false,
): PlacedEpisode[] {
  return airings.map(({ season, number, ordinal }) => ({
    seasonNumber: season,
    number,
    airDate: airDateOf(ordinal, premiere),
    watched,
  }));
}

export interface SplitShow {
  tvMaze: readonly SeasonSize[];
  tmdb: readonly SeasonSize[];
  contested: readonly number[];
  stored?: readonly PlacedEpisode[];
  showStatus?: ShowStatus;
}

export function layoutFactsOf(
  { tvMaze, tmdb, contested, stored = [], showStatus = ShowStatus.ENDED }: SplitShow,
  premiere: Date,
  now: Date,
): SeasonLayoutFacts {
  const ours = alignableScheduledEpisodes(tvMazeSchedule(tvMaze, premiere));
  const localized = tmdbSeasonEpisodes(tmdb, premiere);
  const theirs = alignableTmdbEpisodes(localized, localized);
  return {
    tvMaze: ours,
    tmdb: theirs,
    pairs: alignEpisodes(ours, theirs).pairs,
    tmdbSeasons: tmdb.map(({ season }) => season),
    contestedSeasons: contested,
    showStatus,
    stored,
    nowMs: now.getTime(),
  };
}
