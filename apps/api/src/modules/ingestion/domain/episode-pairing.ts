import { MS_PER_DAY } from '@/common/constants';
import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import {
  MAX_PAIRED_AIR_DATE_GAP_DAYS,
  SPECIALS_SEASON_NUMBER,
} from './constants/episode-details.constants';
import { type StoredEpisode } from './models/episode-details.model';
import {
  type EpisodesBySeason,
  type PairableEpisode,
  type PairableEpisodesBySeason,
  type TmdbSeasonEpisodes,
} from './models/episode-sources.model';
import { type NormalizedEpisode, type NormalizedSeason } from './models/normalized-media.model';

const PARENTHESES = /\([^)]*\)/g;
const LEADING_ARTICLE = /^\s*the\s+/;
const NON_ALPHANUMERIC = /[^\p{L}\p{N}]/gu;
const NUMBERED_EPISODE_KEY = /^episode\d+$/;
const SEGMENT_SEPARATOR = ' / ';
const JOINED_OVERVIEW_SEPARATOR = '\n\n';
const MAX_PAIRED_AIR_DATE_GAP_MS = MAX_PAIRED_AIR_DATE_GAP_DAYS * MS_PER_DAY;

function titleKey(title: string | null | undefined): string | null {
  const key = (title ?? '')
    .toLowerCase()
    .replace(PARENTHESES, '')
    .replace(LEADING_ARTICLE, '')
    .replace(NON_ALPHANUMERIC, '');
  return key && !NUMBERED_EPISODE_KEY.test(key) ? key : null;
}

export function segmentTitles(title: string | null | undefined): string[] {
  const segments = (title ?? '').split(SEGMENT_SEPARATOR).map((segment) => segment.trim());
  return segments.length > 1 && segments.every(Boolean) ? segments : [];
}

function byUniqueTitle<T extends PairableEpisode>(episodes: readonly T[]): Map<string, T> {
  const unique = new Map<string, T>();
  const repeated = new Set<string>();
  for (const episode of episodes) {
    const key = titleKey(episode.title);
    if (!key || repeated.has(key)) continue;
    if (unique.delete(key)) repeated.add(key);
    else unique.set(key, episode);
  }
  return unique;
}

function airDatesConflict(ours?: Date | null, tmdb?: Date | null): boolean {
  if (!ours || !tmdb) return false;
  return Math.abs(ours.getTime() - tmdb.getTime()) > MAX_PAIRED_AIR_DATE_GAP_MS;
}

function joinedIfAll(texts: readonly (string | null)[], separator: string): string | null {
  return texts.every((text) => text !== null) ? texts.join(separator) : null;
}

function sumIfAll(values: readonly (number | null | undefined)[]): number | null {
  return values.every((value): value is number => typeof value === 'number')
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}

function combinedSegments(segments: readonly NormalizedEpisode[]): NormalizedEpisode {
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

class SeasonPairing {
  private readonly localizedByNumber: Map<number, NormalizedEpisode>;
  private readonly englishByTitle: Map<string, NormalizedEpisode>;
  private readonly used = new Set<number>();
  readonly pairs = new Map<number, NormalizedEpisode>();

  constructor(
    private readonly localized: readonly NormalizedEpisode[],
    english: readonly NormalizedEpisode[],
  ) {
    this.localizedByNumber = new Map(localized.map((episode) => [episode.number, episode]));
    this.englishByTitle = byUniqueTitle(english);
  }

  pairByNumber(episodes: readonly PairableEpisode[]): void {
    if (episodes.length !== this.localized.length) return;
    for (const episode of episodes) {
      const match = this.localizedByNumber.get(episode.number);
      if (match && !airDatesConflict(episode.airDate, match.airDate)) {
        this.pair(episode.number, [match]);
      }
    }
  }

  pairByTitle(episodes: readonly PairableEpisode[]): void {
    for (const [key, episode] of byUniqueTitle(episodes)) {
      if (this.pairs.has(episode.number)) continue;
      const wholeTitleTwin = this.unusedTwinByTitle(key);
      const matches = wholeTitleTwin ? [wholeTitleTwin] : this.segmentMatches(episode.title);
      if (matches.length > 0) this.pair(episode.number, matches);
    }
  }

  private segmentMatches(title: string | null): NormalizedEpisode[] {
    const matches: NormalizedEpisode[] = [];
    for (const segment of segmentTitles(title)) {
      const key = titleKey(segment);
      const match = key ? this.unusedTwinByTitle(key) : undefined;
      if (!match || matches.includes(match)) return [];
      matches.push(match);
    }
    return matches;
  }

  private unusedTwinByTitle(key: string): NormalizedEpisode | undefined {
    const english = this.englishByTitle.get(key);
    const match = english && this.localizedByNumber.get(english.number);
    return match && !this.used.has(match.number) ? match : undefined;
  }

  private pair(number: number, matches: readonly NormalizedEpisode[]): void {
    matches.forEach((match) => this.used.add(match.number));
    this.pairs.set(number, matches.length === 1 ? matches[0] : combinedSegments(matches));
  }
}

export function pairTmdbEpisodes(
  seasonNumber: number,
  episodes: readonly PairableEpisode[],
  tmdb: TmdbSeasonEpisodes,
): Map<number, NormalizedEpisode> {
  const pairing = new SeasonPairing(
    tmdb.localized.get(seasonNumber) ?? [],
    tmdb.english.get(seasonNumber) ?? [],
  );
  pairing.pairByNumber(episodes);
  pairing.pairByTitle(episodes);
  return pairing.pairs;
}

function hasNumberDateConflict(
  episodes: readonly PairableEpisode[],
  localized: readonly NormalizedEpisode[],
): boolean {
  const localizedByNumber = new Map(localized.map((episode) => [episode.number, episode]));
  return episodes.some((episode) =>
    airDatesConflict(episode.airDate, localizedByNumber.get(episode.number)?.airDate),
  );
}

export function hasSegmentTitles(episodes: readonly Pick<PairableEpisode, 'title'>[]): boolean {
  return episodes.some(({ title }) => segmentTitles(title).length > 0);
}

export function seasonsNeedingEnglishTitles(
  episodesBySeason: PairableEpisodesBySeason,
  localized: EpisodesBySeason,
): number[] {
  return [...episodesBySeason]
    .filter(([season, episodes]) => {
      const tmdbEpisodes = localized.get(season);
      return (
        tmdbEpisodes !== undefined &&
        (tmdbEpisodes.length !== episodes.length ||
          hasNumberDateConflict(episodes, tmdbEpisodes) ||
          hasSegmentTitles(episodes))
      );
    })
    .map(([season]) => season);
}

function isFromTvMaze(episode: NormalizedEpisode): boolean {
  return episode.tmdbId === undefined;
}

export function tvMazeSeasonEpisodes(
  seasons: readonly NormalizedSeason[],
): Map<number, NormalizedEpisode[]> {
  return new Map(
    seasons
      .filter(
        (season) => season.number > SPECIALS_SEASON_NUMBER && season.episodes.some(isFromTvMaze),
      )
      .map((season) => [season.number, season.episodes]),
  );
}

export function storedSeasonEpisodes(
  stored: readonly StoredEpisode[],
  seasonNumbers: readonly number[],
): Map<number, StoredEpisode[]> {
  const bySeason = new Map(seasonNumbers.map((season) => [season, [] as StoredEpisode[]]));
  for (const episode of stored) bySeason.get(episode.seasonNumber)?.push(episode);
  return bySeason;
}

export function renumberedSeasons(
  episodesBySeason: PairableEpisodesBySeason,
  localized: EpisodesBySeason,
): number[] {
  return [...episodesBySeason]
    .filter(([season, episodes]) => {
      const tmdbCount = localized.get(season)?.length;
      return tmdbCount !== undefined && tmdbCount !== episodes.length;
    })
    .map(([season]) => season);
}
