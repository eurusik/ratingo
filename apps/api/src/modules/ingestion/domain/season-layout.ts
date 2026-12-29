import { MS_PER_DAY } from '@/common/constants';

import {
  MAX_PAIRED_AIR_DATE_GAP_DAYS,
  SPECIALS_SEASON_NUMBER,
} from './constants/episode-details.constants';
import {
  FIRST_YEAR_NUMBERED_SEASON,
  MIN_OWN_SEASON_PAIRED_SHARE,
  SeasonLayout,
  TOLERATED_MISSING_EPISODES,
  TOLERATED_MISSING_SHARE,
} from './constants/season-layout.constants';
import { episodeKey } from './episode-key';
import { type AlignableEpisode } from './models/episode-alignment.model';
import {
  type PlacedEpisode,
  type SeasonLayoutFacts,
  type SeasonPlan,
  type SeasonSources,
} from './models/season-layout.model';
import { isAnnouncedNextSeason } from './next-season-announcement';

const SAME_AIRING_GAP_MS = MAX_PAIRED_AIR_DATE_GAP_DAYS * MS_PER_DAY;

interface Airing {
  aired: boolean;
  knownToBoth: boolean;
  tvMazeSeasons: number[];
  tmdbSeasons: number[];
}

interface ScoredPlan {
  plan: SeasonPlan;
  missing: number;
  displaced: number;
  displacedWatched: number;
}

export function isYearNumbered(season: number): boolean {
  return season >= FIRST_YEAR_NUMBERED_SEASON;
}

function seasonsOf(episodes: readonly AlignableEpisode[]): number[] {
  return [...new Set(episodes.map(({ season }) => season))].sort((a, b) => a - b);
}

function agreedSeasons({ tvMaze, contestedSeasons }: SeasonSources): number[] {
  return seasonsOf(tvMaze).filter((season) => !contestedSeasons.includes(season));
}

function announcedAfter(
  knownSeasons: readonly number[],
  foreignSeasons: readonly number[],
  { tvMaze, showStatus }: SeasonSources,
): number[] {
  const lastKnownSeasonNumber = Math.max(SPECIALS_SEASON_NUMBER, ...knownSeasons);
  return foreignSeasons.filter((seasonNumber) =>
    isAnnouncedNextSeason({
      seasonNumber,
      lastKnownSeasonNumber,
      showStatus,
      hasDatedEpisode: tvMaze.some(({ season, airDate }) => season === seasonNumber && !!airDate),
    }),
  );
}

export function sharedSeasonPlan(
  sources: SeasonSources,
  foreignSeasons: readonly number[] = sources.contestedSeasons,
): SeasonPlan {
  const agreed = agreedSeasons(sources);
  return {
    layout: SeasonLayout.SHARED,
    tvMazeSeasons: [...agreed, ...announcedAfter(sources.tmdbSeasons, foreignSeasons, sources)],
    tmdbSeasons: sources.tmdbSeasons.filter((season) => !agreed.includes(season)),
    seasonsStartingAlike: agreed,
  };
}

function tmdbSeasonPlan({ tmdbSeasons }: SeasonSources): SeasonPlan {
  return {
    layout: SeasonLayout.TMDB,
    tvMazeSeasons: [],
    tmdbSeasons: [...tmdbSeasons],
    seasonsStartingAlike: [],
  };
}

function seasonsStartingAlike({ pairs }: SeasonLayoutFacts): number[] {
  return pairs
    .filter(({ ours: [ours], tmdb: [tmdb] }) => {
      return ours.season === tmdb.season && ours.number === 1 && tmdb.number === 1;
    })
    .map(({ ours: [{ season }] }) => season);
}

function tvMazeSeasonPlan(
  facts: SeasonLayoutFacts,
  ownSeasons: readonly number[],
  foreignSeasons: readonly number[],
): SeasonPlan {
  const listed = [...agreedSeasons(facts), ...ownSeasons];
  const coveredByTvMaze = new Set(facts.pairs.flatMap(({ tmdb }) => seasonsOf(tmdb)));
  const onlyInTmdb = facts.tmdbSeasons.filter(
    (season) => !listed.includes(season) && !coveredByTvMaze.has(season),
  );
  const announced = announcedAfter([...listed, ...onlyInTmdb], foreignSeasons, facts);
  return {
    layout: SeasonLayout.TVMAZE,
    tvMazeSeasons: [...listed, ...announced],
    tmdbSeasons: onlyInTmdb,
    seasonsStartingAlike: seasonsStartingAlike(facts),
  };
}

function ownContestedSeasons({ tvMaze, pairs, contestedSeasons }: SeasonLayoutFacts): number[] {
  const paired = new Set(pairs.flatMap(({ ours }) => ours));
  return contestedSeasons.filter((season) => {
    const episodes = tvMaze.filter((episode) => episode.season === season);
    const pairedCount = episodes.filter((episode) => paired.has(episode)).length;
    return pairedCount > 0 && pairedCount >= episodes.length * MIN_OWN_SEASON_PAIRED_SHARE;
  });
}

function hasAired({ airDate }: AlignableEpisode, nowMs: number): boolean {
  return !!airDate && airDate.getTime() <= nowMs;
}

function airedAirings({ tvMaze, tmdb, pairs, nowMs }: SeasonLayoutFacts): Airing[] {
  const paired = new Set<AlignableEpisode>(pairs.flatMap((pair) => [...pair.ours, ...pair.tmdb]));
  return [
    ...pairs,
    ...tvMaze.filter((episode) => !paired.has(episode)).map((e) => ({ ours: [e], tmdb: [] })),
    ...tmdb.filter((episode) => !paired.has(episode)).map((e) => ({ ours: [], tmdb: [e] })),
  ]
    .map((sides) => ({
      aired: [...sides.ours, ...sides.tmdb].some((episode) => hasAired(episode, nowMs)),
      knownToBoth: sides.ours.length > 0 && sides.tmdb.length > 0,
      tvMazeSeasons: seasonsOf(sides.ours),
      tmdbSeasons: seasonsOf(sides.tmdb),
    }))
    .filter(({ aired }) => aired);
}

function includesAiring(plan: SeasonPlan, airing: Airing): boolean {
  return (
    airing.tvMazeSeasons.some((season) => plan.tvMazeSeasons.includes(season)) ||
    airing.tmdbSeasons.some((season) => plan.tmdbSeasons.includes(season))
  );
}

function displacedEpisodes(
  plan: SeasonPlan,
  { tvMaze, tmdb, stored }: SeasonLayoutFacts,
): PlacedEpisode[] {
  const planned = new Map(
    [
      ...tvMaze.filter(({ season }) => plan.tvMazeSeasons.includes(season)),
      ...tmdb.filter(({ season }) => plan.tmdbSeasons.includes(season)),
    ].map((episode) => [
      episodeKey({ seasonNumber: episode.season, number: episode.number }),
      episode,
    ]),
  );
  return stored.filter((episode) => {
    const next = planned.get(episodeKey(episode));
    if (!next) return true;
    if (!next.airDate || !episode.airDate) return false;
    return Math.abs(next.airDate.getTime() - episode.airDate.getTime()) > SAME_AIRING_GAP_MS;
  });
}

function comparePlans(a: ScoredPlan, b: ScoredPlan): number {
  return (
    a.displacedWatched - b.displacedWatched || a.displaced - b.displaced || a.missing - b.missing
  );
}

export function chooseSeasonPlan(facts: SeasonLayoutFacts): SeasonPlan {
  const ownSeasons = ownContestedSeasons(facts);
  const foreignSeasons = facts.contestedSeasons.filter((season) => !ownSeasons.includes(season));
  const shared = sharedSeasonPlan(facts, foreignSeasons);
  if (ownSeasons.length === 0) return shared;

  const airings = airedAirings(facts);
  const scored = (plan: SeasonPlan): ScoredPlan => {
    const displaced = displacedEpisodes(plan, facts);
    return {
      plan,
      missing: airings.filter((airing) => !includesAiring(plan, airing)).length,
      displaced: displaced.length,
      displacedWatched: displaced.filter(({ watched }) => watched).length,
    };
  };
  const sharedIsComplete = airings
    .filter(({ knownToBoth }) => knownToBoth)
    .every((airing) => includesAiring(shared, airing));
  const tvMaze = scored(tvMazeSeasonPlan(facts, ownSeasons, foreignSeasons));
  const candidates = sharedIsComplete
    ? [scored(shared), tvMaze]
    : [tvMaze, scored(tmdbSeasonPlan(facts))];

  const tolerated = Math.max(
    TOLERATED_MISSING_EPISODES,
    Math.floor(airings.length * TOLERATED_MISSING_SHARE),
  );
  const fewestMissing = Math.min(...candidates.map(({ missing }) => missing));
  return candidates
    .filter(({ missing }) => missing <= fewestMissing + tolerated)
    .sort(comparePlans)[0].plan;
}
