import { MS_PER_DAY } from '@/common/constants';

import {
  Evidence,
  MIN_SAME_SHAPE_EPISODES,
  MIN_SHIFTED_AIR_DAY_MATCHES,
  NEIGHBOUR_AIR_DAY_OFFSETS,
} from './constants/episode-alignment.constants';
import {
  dateEvidence,
  type EpisodeFeatures,
  runtimeEvidence,
  type StepScorer,
} from './episode-step-scorer';

export type IndexPair = [ours: number, tmdb: number];

function indicesBySeason(features: readonly EpisodeFeatures[]): Map<number, number[]> {
  const bySeason = new Map<number, number[]>();
  features.forEach(({ season }, index) => {
    const indices = bySeason.get(season) ?? [];
    indices.push(index);
    bySeason.set(season, indices);
  });
  return bySeason;
}

function airDayOf({ airMs, airYearOnly }: EpisodeFeatures): number | null {
  return airMs === null || airYearOnly ? null : Math.floor(airMs / MS_PER_DAY);
}

function uniqueIndexByAirDay(
  features: readonly EpisodeFeatures[],
  indices: readonly number[],
): Map<number, number> {
  const unique = new Map<number, number>();
  const repeated = new Set<number>();
  for (const index of indices) {
    const airDay = airDayOf(features[index]);
    if (airDay === null || repeated.has(airDay)) continue;
    if (unique.delete(airDay)) repeated.add(airDay);
    else unique.set(airDay, index);
  }
  return unique;
}

function indicesByTitleKey(features: readonly EpisodeFeatures[]): Map<string, Set<number>> {
  const byKey = new Map<string, Set<number>>();
  features.forEach(({ keys }, index) => {
    for (const { key } of keys) {
      const indices = byKey.get(key) ?? new Set<number>();
      indices.add(index);
      byKey.set(key, indices);
    }
  });
  return byKey;
}

class SeasonShape {
  private readonly tmdbByDay: Map<number, number>;
  private readonly tmdbByKey: Map<string, Set<number>>;

  constructor(
    private readonly scorer: StepScorer,
    private readonly ours: readonly EpisodeFeatures[],
    private readonly tmdb: readonly EpisodeFeatures[],
  ) {
    this.tmdbByDay = uniqueIndexByAirDay(
      tmdb,
      tmdb.map((_, j) => j),
    );
    this.tmdbByKey = indicesByTitleKey(tmdb);
  }

  numberPairs(oursSeason: readonly number[], tmdbSeason: readonly number[]): IndexPair[] {
    if (!this.sameNumbering(oursSeason, tmdbSeason)) return [];
    const pairs = oursSeason.map((i, position): IndexPair => [i, tmdbSeason[position]]);
    const trusted =
      this.fitByNumber(pairs) &&
      !this.datesShiftTheSeason(pairs) &&
      !this.titlesMoveAnEpisode(pairs);
    return trusted ? pairs : [];
  }

  private sameNumbering(oursSeason: readonly number[], tmdbSeason: readonly number[]): boolean {
    return (
      oursSeason.length === tmdbSeason.length &&
      oursSeason.length >= MIN_SAME_SHAPE_EPISODES &&
      oursSeason.every(
        (i, position) => this.ours[i].number === this.tmdb[tmdbSeason[position]].number,
      )
    );
  }

  private fitByNumber(pairs: readonly IndexPair[]): boolean {
    return pairs.every(
      ([i, j]) =>
        this.ours[i].segments.length === 0 &&
        this.scorer.single(i, j).title >= 0 &&
        runtimeEvidence(this.ours[i].runtime, this.tmdb[j].runtime) >= 0,
    );
  }

  private datesShiftTheSeason(pairs: readonly IndexPair[]): boolean {
    const withUniqueDay = new Set(
      uniqueIndexByAirDay(
        this.ours,
        pairs.map(([i]) => i),
      ).values(),
    );
    const shifts = new Map<number, number>();
    for (const pair of pairs) {
      if (!withUniqueDay.has(pair[0])) continue;
      for (const shift of this.sameDayShifts(pair)) {
        shifts.set(shift, (shifts.get(shift) ?? 0) + 1);
      }
    }
    return [...shifts.values()].some((count) => count >= MIN_SHIFTED_AIR_DAY_MATCHES);
  }

  private sameDayShifts([i, partner]: IndexPair): number[] {
    const airDay = airDayOf(this.ours[i]);
    if (airDay === null || this.airsSameDay(i, partner)) return [];
    return NEIGHBOUR_AIR_DAY_OFFSETS.flatMap((offset) => {
      const other = this.tmdbByDay.get(airDay + offset);
      return other !== undefined && other !== partner && this.airsSameDay(i, other)
        ? [other - partner]
        : [];
    });
  }

  private airsSameDay(i: number, j: number): boolean {
    return dateEvidence(this.ours[i], this.tmdb[j]) === Evidence.SAME_DAY;
  }

  private titlesMoveAnEpisode(pairs: readonly IndexPair[]): boolean {
    const tmdbSeason = pairs.map(([, j]) => j);
    return pairs.some(
      (pair) =>
        this.titleNamesAnotherShowEpisode(pair) ||
        this.titleFitsAnotherSeasonEpisode(pair, tmdbSeason),
    );
  }

  private titleNamesAnotherShowEpisode([i, partner]: IndexPair): boolean {
    return this.ours[i].keys.some(({ key }) => {
      const indices = this.tmdbByKey.get(key);
      return indices !== undefined && !indices.has(partner);
    });
  }

  private titleFitsAnotherSeasonEpisode(
    [i, partner]: IndexPair,
    tmdbSeason: readonly number[],
  ): boolean {
    if (this.hasStrongTitle(i, partner)) return false;
    return tmdbSeason.some((j) => j !== partner && this.hasStrongTitle(i, j));
  }

  private hasStrongTitle(i: number, j: number): boolean {
    return this.scorer.single(i, j).title === Evidence.STRONG_TITLE;
  }
}

export function sameShapeSeasonPairs(
  scorer: StepScorer,
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
): IndexPair[] {
  const shape = new SeasonShape(scorer, ours, tmdb);
  const tmdbBySeason = indicesBySeason(tmdb);
  return [...indicesBySeason(ours)].flatMap(([season, oursSeason]) =>
    shape.numberPairs(oursSeason, tmdbBySeason.get(season) ?? []),
  );
}
