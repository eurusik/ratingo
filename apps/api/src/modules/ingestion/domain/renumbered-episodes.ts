import { MS_PER_DAY } from '@/common/constants';

import { PairMethod, type PairMethodType } from './constants/episode-alignment.constants';
import { MAX_PAIRED_AIR_DATE_GAP_DAYS } from './constants/episode-details.constants';
import { episodeKey } from './episode-key';
import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type AlignedPair,
  type EpisodeKey,
} from './models/episode-alignment.model';
import { type RenumberedEpisode } from './models/normalized-media.model';
import {
  type PlacedEpisode,
  type SeasonLayoutFacts,
  type SeasonPlan,
} from './models/season-layout.model';

const TITLE_METHODS: ReadonlySet<PairMethodType> = new Set([
  PairMethod.DATE_TITLE,
  PairMethod.TITLE,
  PairMethod.SEGMENTS,
]);
const SAME_AIRING_GAP_MS = MAX_PAIRED_AIR_DATE_GAP_DAYS * MS_PER_DAY;

type SourcePair = AlignedPair<AlignableEpisode, AlignableTmdbEpisode>;
type DatedEpisode = PlacedEpisode & { airDate: Date };

function placeOf({ season, number }: AlignableEpisode): EpisodeKey {
  return { seasonNumber: season, number };
}

function byPlace<Episode extends AlignableEpisode>(
  episodes: readonly Episode[],
): Map<string, Episode> {
  return new Map(episodes.map((episode) => [episodeKey(placeOf(episode)), episode]));
}

function airedTogether(a: Date | null | undefined, b: Date | null | undefined): boolean {
  return !!a && !!b && Math.abs(a.getTime() - b.getTime()) <= SAME_AIRING_GAP_MS;
}

function plannedSide(
  { tvMazeSeasons, tmdbSeasons }: SeasonPlan,
  { ours, tmdb }: SourcePair,
): AlignableEpisode | undefined {
  return (
    ours.find(({ season }) => tvMazeSeasons.includes(season)) ??
    tmdb.find(({ season }) => tmdbSeasons.includes(season))
  );
}

function onlyDatesDiffer(
  from: PlacedEpisode,
  to: AlignableEpisode,
  { method }: SourcePair,
): boolean {
  return from.seasonNumber === to.season && !TITLE_METHODS.has(method);
}

export function displacedEpisodes(
  plan: SeasonPlan,
  { tvMaze, tmdb, stored }: SeasonLayoutFacts,
): PlacedEpisode[] {
  const planned = byPlace<AlignableEpisode>([
    ...tvMaze.filter(({ season }) => plan.tvMazeSeasons.includes(season)),
    ...tmdb.filter(({ season }) => plan.tmdbSeasons.includes(season)),
  ]);
  return stored.filter((episode) => {
    const next = planned.get(episodeKey(episode));
    if (!next) return true;
    if (!next.airDate || !episode.airDate) return false;
    return !airedTogether(next.airDate, episode.airDate);
  });
}

export function renumberedEpisodes(
  plan: SeasonPlan,
  facts: SeasonLayoutFacts,
): RenumberedEpisode[] {
  const pairOf = new Map<AlignableEpisode, SourcePair>(
    facts.pairs.flatMap((pair) => [...pair.ours, ...pair.tmdb].map((side) => [side, pair])),
  );
  const listings = [byPlace(facts.tvMaze), byPlace(facts.tmdb)];

  const newPlaces = (episode: PlacedEpisode): EpisodeKey[] =>
    listings.flatMap((listing) => {
      const listed = listing.get(episodeKey(episode));
      const pair = listed && pairOf.get(listed);
      const planned = pair && plannedSide(plan, pair);
      if (!planned || !airedTogether(listed.airDate, episode.airDate)) return [];
      if (!airedTogether(planned.airDate, episode.airDate)) return [];
      return onlyDatesDiffer(episode, planned, pair) ? [] : [placeOf(planned)];
    });

  return displacedEpisodes(plan, facts)
    .filter((episode): episode is DatedEpisode => episode.airDate !== null)
    .flatMap((episode) => {
      const places = new Map(newPlaces(episode).map((place) => [episodeKey(place), place]));
      if (places.size !== 1) return [];
      const [to] = places.values();
      const { seasonNumber, number, airDate } = episode;
      return [{ from: { seasonNumber, number }, to, airDate }];
    })
    .sort((a, b) => a.from.seasonNumber - b.from.seasonNumber || a.from.number - b.from.number);
}
