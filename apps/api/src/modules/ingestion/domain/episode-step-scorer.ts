import { MS_PER_DAY } from '@/common/constants';

import {
  CONTRADICTING_TITLE_SIMILARITY,
  DAYS_PER_YEAR_ONLY_DATE,
  DRIFTED_AIR_GAP_DAYS,
  Evidence,
  MAX_PAIR_CONFIDENCE,
  MAX_SEGMENTS_PER_EPISODE,
  NEUTRAL_PAIR_CONFIDENCE,
  RUNTIME_FIT_RATIO,
  RUNTIME_MISFIT_RATIO,
  SAME_DAY_AIR_GAP_DAYS,
  SCORE_PER_CONFIDENCE,
  STRONG_TITLE_SIMILARITY,
  TWO_PART_EPISODES,
  UNRELATED_AIR_GAP_DAYS,
  WEAK_TITLE_SIMILARITY,
} from './constants/episode-alignment.constants';
import { segmentTitles, type TitleKey, titleKeyOf, titleSimilarity } from './episode-title-match';
import { type AlignableEpisode } from './models/episode-alignment.model';

const SCORE_ROWS_THE_ALIGNER_REACHES_BACK = 3;

export const NO_EVIDENCE: StepScore = { value: 0, date: 0, title: 0 };

export interface EpisodeFeatures {
  season: number;
  number: number;
  keys: TitleKey[];
  latinKeys: TitleKey[];
  segments: TitleKey[][];
  airMs: number | null;
  airYearOnly: boolean;
  runtime: number | null;
}

export interface StepScore {
  value: number;
  date: number;
  title: number;
}

function presentKeys(titles: readonly (string | null | undefined)[]): TitleKey[] {
  return titles.flatMap((title) => {
    const key = titleKeyOf(title);
    return key ? [key] : [];
  });
}

function segmentKeys(titles: readonly (string | null | undefined)[]): TitleKey[][] {
  return titles.flatMap((title) => {
    const segments = segmentTitles(title);
    if (segments.length > MAX_SEGMENTS_PER_EPISODE) return [];
    const keys = segments.map(titleKeyOf);
    return keys.length > 0 && keys.every((key) => key !== null) ? [keys as TitleKey[]] : [];
  });
}

function isYearOnly(airDate: Date): boolean {
  return airDate.getUTCMonth() === 0 && airDate.getUTCDate() === 1;
}

export function featuresOf(episode: AlignableEpisode): EpisodeFeatures {
  const keys = presentKeys(episode.titles);
  return {
    season: episode.season,
    number: episode.number,
    keys,
    latinKeys: keys.filter(({ latin }) => latin),
    segments: segmentKeys(episode.titles),
    airMs: episode.airDate ? episode.airDate.getTime() : null,
    airYearOnly: episode.airDate ? isYearOnly(episode.airDate) : false,
    runtime: episode.runtime && episode.runtime > 0 ? episode.runtime : null,
  };
}

export function dateEvidence(ours: EpisodeFeatures, tmdb: EpisodeFeatures): number {
  if (ours.airMs === null || tmdb.airMs === null) return 0;
  const gapDays = Math.abs(ours.airMs - tmdb.airMs) / MS_PER_DAY;
  if (ours.airYearOnly || tmdb.airYearOnly) {
    return gapDays > DAYS_PER_YEAR_ONLY_DATE ? Evidence.DISTANT_DATE : 0;
  }
  if (gapDays <= SAME_DAY_AIR_GAP_DAYS) return Evidence.SAME_DAY;
  if (gapDays <= DRIFTED_AIR_GAP_DAYS) return Evidence.DRIFTED_DATE;
  return gapDays <= UNRELATED_AIR_GAP_DAYS ? 0 : Evidence.DISTANT_DATE;
}

function bestSimilarity(ours: readonly TitleKey[], tmdb: readonly TitleKey[]): number {
  let best = 0;
  for (const a of ours) for (const b of tmdb) best = Math.max(best, titleSimilarity(a, b));
  return best;
}

function contradicts(ours: EpisodeFeatures, tmdb: EpisodeFeatures): boolean {
  return (
    ours.latinKeys.length > 0 &&
    tmdb.latinKeys.length > 0 &&
    bestSimilarity(ours.latinKeys, tmdb.latinKeys) < CONTRADICTING_TITLE_SIMILARITY
  );
}

function titleEvidence(ours: EpisodeFeatures, tmdb: EpisodeFeatures): number {
  const similarity = bestSimilarity(ours.keys, tmdb.keys);
  if (similarity >= STRONG_TITLE_SIMILARITY) return Evidence.STRONG_TITLE;
  if (similarity >= WEAK_TITLE_SIMILARITY) return Evidence.WEAK_TITLE;
  return contradicts(ours, tmdb) ? Evidence.CONTRADICTING_TITLE : 0;
}

export function runtimeEvidence(ours: number | null, tmdb: number | null): number {
  if (ours === null || tmdb === null) return 0;
  const ratio = Math.min(ours, tmdb) / Math.max(ours, tmdb);
  if (ratio >= RUNTIME_FIT_RATIO) return Evidence.RUNTIME_FIT;
  return ratio <= RUNTIME_MISFIT_RATIO ? Evidence.RUNTIME_MISFIT : 0;
}

function summedRuntime(episodes: readonly EpisodeFeatures[]): number | null {
  return episodes.every(({ runtime }) => runtime !== null)
    ? episodes.reduce((sum, { runtime }) => sum + (runtime ?? 0), 0)
    : null;
}

function numberEvidence(ours: EpisodeFeatures, tmdb: EpisodeFeatures): number {
  return ours.season === tmdb.season && ours.number === tmdb.number
    ? Evidence.SAME_SEASON_NUMBER
    : 0;
}

function score(date: number, title: number, rest: number): StepScore {
  const trustedDate = title === Evidence.STRONG_TITLE ? Math.max(date, 0) : date;
  return { value: trustedDate + title + rest, date: trustedDate, title };
}

export function confidenceOf(value: number): number {
  return Math.min(
    MAX_PAIR_CONFIDENCE,
    Math.max(0, NEUTRAL_PAIR_CONFIDENCE + value / SCORE_PER_CONFIDENCE),
  );
}

function couldBeTwoParts(first: EpisodeFeatures, second: EpisodeFeatures | undefined): boolean {
  if (!second) return false;
  if (first.keys.length === 0 && second.keys.length === 0) return true;
  return bestSimilarity(first.keys, second.keys) >= WEAK_TITLE_SIMILARITY;
}

export class StepScorer {
  private readonly twoPartStarts: boolean[];
  private readonly cachedRows = new Map<number, (StepScore | undefined)[]>();

  constructor(
    private readonly ours: readonly EpisodeFeatures[],
    private readonly tmdb: readonly EpisodeFeatures[],
  ) {
    this.twoPartStarts = ours.map((episode, i) => couldBeTwoParts(episode, ours[i + 1]));
  }

  single(i: number, j: number): StepScore {
    const row = this.cachedRow(i);
    return (row[j] ??= this.scoreSingle(i, j));
  }

  private cachedRow(i: number): (StepScore | undefined)[] {
    const cached = this.cachedRows.get(i);
    if (cached) return cached;
    if (this.cachedRows.size >= SCORE_ROWS_THE_ALIGNER_REACHES_BACK) {
      const [oldest] = this.cachedRows.keys();
      this.cachedRows.delete(oldest);
    }
    const row = new Array<StepScore | undefined>(this.tmdb.length);
    this.cachedRows.set(i, row);
    return row;
  }

  private scoreSingle(i: number, j: number): StepScore {
    const ours = this.ours[i];
    const tmdb = this.tmdb[j];
    return score(
      dateEvidence(ours, tmdb),
      titleEvidence(ours, tmdb),
      runtimeEvidence(ours.runtime, tmdb.runtime) + numberEvidence(ours, tmdb),
    );
  }

  segments(i: number, j: number, count: number): StepScore | null {
    const ours = this.ours[i];
    if (ours.segments.length === 0) return null;
    const parts = this.tmdb.slice(j, j + count);
    let title: number | null = null;
    for (const segments of ours.segments) {
      if (segments.length !== count) continue;
      const similarities = segments.map((segment, index) =>
        bestSimilarity([segment], parts[index].keys),
      );
      const worst = Math.min(...similarities);
      if (worst < WEAK_TITLE_SIMILARITY) continue;
      title = Math.max(
        title ?? 0,
        worst >= STRONG_TITLE_SIMILARITY ? Evidence.STRONG_TITLE : Evidence.WEAK_TITLE,
      );
    }
    if (title === null) return null;
    return score(
      dateEvidence(ours, parts[0]),
      title,
      runtimeEvidence(ours.runtime, summedRuntime(parts)) + Evidence.MERGED_STEP,
    );
  }

  swapped(i: number, j: number): [StepScore, StepScore] | null {
    const first = this.single(i, j + 1);
    const second = this.single(i + 1, j);
    return first.title > 0 && second.title > 0 ? [first, second] : null;
  }

  twoPart(i: number, j: number): StepScore | null {
    if (!this.twoPartStarts[i]) return null;
    const parts = this.ours.slice(i, i + TWO_PART_EPISODES);
    const tmdb = this.tmdb[j];
    const singles = parts.map((_, offset) => this.single(i + offset, j));
    const titles = singles.map(({ title }) => title);
    const dates = singles.map(({ date }) => date);
    const runtime = runtimeEvidence(summedRuntime(parts), tmdb.runtime);
    const titled = titles.every((title) => title > 0);
    const untitledButFitting =
      titles.every((title) => title === 0) &&
      dates.every((date) => date === Evidence.SAME_DAY) &&
      runtime > 0;
    if (!titled && !untitledButFitting) return null;
    return score(Math.min(...dates), Math.min(...titles), runtime + Evidence.MERGED_STEP);
  }
}
