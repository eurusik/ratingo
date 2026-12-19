import { MS_PER_DAY } from '@/common/constants';

import {
  ALIGNMENT_GAP_CELL_LIMIT,
  Evidence,
  MAX_SEGMENTS_PER_EPISODE,
  MIN_ANCHOR_TITLE_LENGTH,
  NEUTRAL_PAIR_CONFIDENCE,
  PAIR_MIN_CONFIDENCE,
  PairMethod,
  type PairMethodType,
  SKIP_EPISODE_COST,
  TWO_PART_EPISODES,
} from './constants/episode-alignment.constants';
import {
  confidenceOf,
  dateEvidence,
  type EpisodeFeatures,
  featuresOf,
  NO_EVIDENCE,
  type StepScore,
  StepScorer,
} from './episode-step-scorer';
import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type EpisodeAlignment,
} from './models/episode-alignment.model';
import { type IndexPair, sameShapeSeasonPairs } from './same-shape-seasons';

interface MatchStep {
  ours: number[];
  tmdb: number[];
  score: StepScore;
}

type Step = MatchStep | null;

const Move = {
  NONE: 0,
  SINGLE: 1,
  TWO_PART: 2,
  SKIP_OURS: 3,
  SKIP_TMDB: 4,
  SEGMENTS: 5,
  SWAP: 6,
} as const;
type MoveType = (typeof Move)[keyof typeof Move];

const SWAPPED_EPISODES = 2;

function bySeasonAndNumber(a: AlignableEpisode, b: AlignableEpisode): number {
  return a.season - b.season || a.number - b.number;
}

class WindowAligner {
  private readonly width: number;
  private readonly totals: Float64Array;
  private readonly moves: Uint8Array;
  private readonly segmentCounts: Uint8Array;

  constructor(
    private readonly scorer: StepScorer,
    private readonly oursStart: number,
    private readonly oursEnd: number,
    private readonly tmdbStart: number,
    private readonly tmdbEnd: number,
  ) {
    this.width = tmdbEnd - tmdbStart + 1;
    const cells = (oursEnd - oursStart + 1) * this.width;
    this.totals = new Float64Array(cells).fill(Number.NEGATIVE_INFINITY);
    this.moves = new Uint8Array(cells);
    this.segmentCounts = new Uint8Array(cells);
  }

  align(): Step[] {
    this.fill();
    return this.backtrack();
  }

  private cell(i: number, j: number): number {
    return i * this.width + j;
  }

  private offer(at: number, total: number, move: MoveType, segmentCount = 0): void {
    if (total <= this.totals[at]) return;
    this.totals[at] = total;
    this.moves[at] = move;
    this.segmentCounts[at] = segmentCount;
  }

  private fill(): void {
    const rows = this.oursEnd - this.oursStart;
    const columns = this.tmdbEnd - this.tmdbStart;
    this.totals[0] = 0;
    for (let i = 0; i <= rows; i++) {
      for (let j = i === 0 ? 1 : 0; j <= columns; j++) this.relax(i, j);
    }
  }

  private extend(
    at: number,
    from: number,
    step: number | undefined,
    move: MoveType,
    count = 0,
  ): void {
    if (step !== undefined) this.offer(at, this.totals[from] + step, move, count);
  }

  private relax(i: number, j: number): void {
    const at = this.cell(i, j);
    const ours = this.oursStart + i;
    const tmdb = this.tmdbStart + j;
    if (i > 0) this.extend(at, this.cell(i - 1, j), -SKIP_EPISODE_COST, Move.SKIP_OURS);
    if (j > 0) this.extend(at, this.cell(i, j - 1), -SKIP_EPISODE_COST, Move.SKIP_TMDB);
    if (i === 0 || j === 0) return;

    this.extend(
      at,
      this.cell(i - 1, j - 1),
      this.scorer.single(ours - 1, tmdb - 1).value,
      Move.SINGLE,
    );
    for (let count = 2; count <= Math.min(j, MAX_SEGMENTS_PER_EPISODE); count++) {
      const merged = this.scorer.segments(ours - 1, tmdb - count, count);
      this.extend(at, this.cell(i - 1, j - count), merged?.value, Move.SEGMENTS, count);
    }
    if (i >= SWAPPED_EPISODES && j >= SWAPPED_EPISODES) {
      const swapped = this.scorer.swapped(ours - SWAPPED_EPISODES, tmdb - SWAPPED_EPISODES);
      const value = swapped ? swapped[0].value + swapped[1].value : undefined;
      this.extend(at, this.cell(i - SWAPPED_EPISODES, j - SWAPPED_EPISODES), value, Move.SWAP);
    }
    if (i >= TWO_PART_EPISODES) {
      const merged = this.scorer.twoPart(ours - TWO_PART_EPISODES, tmdb - 1);
      this.extend(at, this.cell(i - TWO_PART_EPISODES, j - 1), merged?.value, Move.TWO_PART);
    }
  }

  private backtrack(): Step[] {
    const steps: Step[] = [];
    let i = this.oursEnd - this.oursStart;
    let j = this.tmdbEnd - this.tmdbStart;
    while (i > 0 || j > 0) {
      const at = this.cell(i, j);
      const ours = this.oursStart + i;
      const tmdb = this.tmdbStart + j;
      switch (this.moves[at]) {
        case Move.SINGLE:
          steps.push({
            ours: [ours - 1],
            tmdb: [tmdb - 1],
            score: this.scorer.single(ours - 1, tmdb - 1),
          });
          i -= 1;
          j -= 1;
          break;
        case Move.SEGMENTS: {
          const count = this.segmentCounts[at];
          steps.push({
            ours: [ours - 1],
            tmdb: range(tmdb - count, tmdb),
            score: this.scorer.segments(ours - 1, tmdb - count, count) ?? NO_EVIDENCE,
          });
          i -= 1;
          j -= count;
          break;
        }
        case Move.TWO_PART:
          steps.push({
            ours: range(ours - TWO_PART_EPISODES, ours),
            tmdb: [tmdb - 1],
            score: this.scorer.twoPart(ours - TWO_PART_EPISODES, tmdb - 1) ?? NO_EVIDENCE,
          });
          i -= TWO_PART_EPISODES;
          j -= 1;
          break;
        case Move.SWAP: {
          const first = ours - SWAPPED_EPISODES;
          const second = tmdb - SWAPPED_EPISODES;
          const [early, late] = this.scorer.swapped(first, second) ?? [NO_EVIDENCE, NO_EVIDENCE];
          steps.push({ ours: [first + 1], tmdb: [second], score: late });
          steps.push({ ours: [first], tmdb: [second + 1], score: early });
          i -= SWAPPED_EPISODES;
          j -= SWAPPED_EPISODES;
          break;
        }
        case Move.SKIP_OURS:
          steps.push(null);
          i -= 1;
          break;
        default:
          steps.push(null);
          j -= 1;
      }
    }
    return steps.reverse();
  }
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, index) => from + index);
}

function uniqueIndexByKey(
  features: readonly EpisodeFeatures[],
  included: (index: number) => boolean = () => true,
): Map<string, number> {
  const unique = new Map<string, number>();
  const repeated = new Set<string>();
  features.forEach(({ keys }, index) => {
    if (!included(index)) return;
    for (const { key } of new Set(keys)) {
      if ([...key].length < MIN_ANCHOR_TITLE_LENGTH || repeated.has(key)) continue;
      if (unique.has(key) && unique.get(key) !== index) {
        unique.delete(key);
        repeated.add(key);
      } else {
        unique.set(key, index);
      }
    }
  });
  return unique;
}

type AnchorCandidates = Map<number, Set<number>>;

function addCandidate(candidates: AnchorCandidates, i: number, j: number): void {
  const set = candidates.get(i) ?? new Set<number>();
  set.add(j);
  candidates.set(i, set);
}

function addTitleCandidates(
  candidates: AnchorCandidates,
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
): void {
  const tmdbByKey = uniqueIndexByKey(tmdb);
  for (const [key, i] of uniqueIndexByKey(ours)) {
    const j = tmdbByKey.get(key);
    if (j !== undefined) addCandidate(candidates, i, j);
  }
}

function addSeasonNumberCandidates(
  candidates: AnchorCandidates,
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
): void {
  const tmdbBySeasonNumber = new Map(
    tmdb.map(({ season, number }, j) => [`${season}:${number}`, j]),
  );
  ours.forEach((episode, i) => {
    const j = tmdbBySeasonNumber.get(`${episode.season}:${episode.number}`);
    if (
      j !== undefined &&
      episode.segments.length === 0 &&
      dateEvidence(episode, tmdb[j]) === Evidence.SAME_DAY
    ) {
      addCandidate(candidates, i, j);
    }
  });
}

function uniqueIndexByAirDay(features: readonly EpisodeFeatures[]): Map<number, number> {
  const unique = new Map<number, number>();
  const repeated = new Set<number>();
  features.forEach(({ airMs, airYearOnly, segments }, index) => {
    if (airMs === null || airYearOnly || segments.length > 0) return;
    const day = Math.floor(airMs / MS_PER_DAY);
    if (repeated.has(day)) return;
    if (unique.delete(day)) repeated.add(day);
    else unique.set(day, index);
  });
  return unique;
}

function addAirDayCandidates(
  candidates: AnchorCandidates,
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
): void {
  const tmdbByDay = uniqueIndexByAirDay(tmdb);
  for (const [day, i] of uniqueIndexByAirDay(ours)) {
    const j = tmdbByDay.get(day);
    if (j !== undefined) addCandidate(candidates, i, j);
  }
}

function candidateAnchors(
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
  scorer: StepScorer,
): [number, number][] {
  const candidates: AnchorCandidates = new Map();
  addTitleCandidates(candidates, ours, tmdb);
  addSeasonNumberCandidates(candidates, ours, tmdb);
  addAirDayCandidates(candidates, ours, tmdb);

  const usedTmdb = new Map<number, number>();
  const anchors: [number, number][] = [];
  for (const [i, js] of candidates) {
    if (js.size !== 1) continue;
    const [j] = js;
    if (confidenceOf(scorer.single(i, j).value) < PAIR_MIN_CONFIDENCE) continue;
    usedTmdb.set(j, (usedTmdb.get(j) ?? 0) + 1);
    anchors.push([i, j]);
  }
  return anchors.filter(([, j]) => usedTmdb.get(j) === 1).sort(([a], [b]) => a - b);
}

function longestIncreasingChain(anchors: readonly [number, number][]): [number, number][] {
  const tails: number[] = [];
  const previous = new Array<number>(anchors.length).fill(-1);
  anchors.forEach(([, j], index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (anchors[tails[middle]][1] < j) low = middle + 1;
      else high = middle;
    }
    if (low > 0) previous[index] = tails[low - 1];
    tails[low] = index;
  });
  const chain: [number, number][] = [];
  for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]) {
    chain.push(anchors[index]);
  }
  return chain.reverse();
}

interface AlignedSteps {
  steps: Step[];
  oversizedWindows: number;
}

class SequenceAligner {
  readonly steps: Step[] = [];
  oversizedWindows = 0;

  constructor(private readonly scorer: StepScorer) {}

  addWindow(oursStart: number, oursEnd: number, tmdbStart: number, tmdbEnd: number): void {
    if (oursEnd === oursStart || tmdbEnd === tmdbStart) return;
    if ((oursEnd - oursStart + 1) * (tmdbEnd - tmdbStart + 1) > ALIGNMENT_GAP_CELL_LIMIT) {
      this.oversizedWindows++;
      return;
    }
    this.steps.push(
      ...new WindowAligner(this.scorer, oursStart, oursEnd, tmdbStart, tmdbEnd).align(),
    );
  }

  addAnchor(i: number, j: number): void {
    this.steps.push({ ours: [i], tmdb: [j], score: this.scorer.single(i, j) });
  }
}

function alignedSteps(
  scorer: StepScorer,
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
): AlignedSteps {
  const aligner = new SequenceAligner(scorer);
  if ((ours.length + 1) * (tmdb.length + 1) <= ALIGNMENT_GAP_CELL_LIMIT) {
    aligner.addWindow(0, ours.length, 0, tmdb.length);
    return aligner;
  }
  let oursFrom = 0;
  let tmdbFrom = 0;
  for (const [i, j] of longestIncreasingChain(candidateAnchors(ours, tmdb, scorer))) {
    aligner.addWindow(oursFrom, i, tmdbFrom, j);
    aligner.addAnchor(i, j);
    oursFrom = i + 1;
    tmdbFrom = j + 1;
  }
  aligner.addWindow(oursFrom, ours.length, tmdbFrom, tmdb.length);
  return aligner;
}

function methodOf(step: MatchStep): PairMethodType {
  if (step.tmdb.length > 1) return PairMethod.SEGMENTS;
  if (step.ours.length > 1) return PairMethod.TWO_PART;
  const { date, title } = step.score;
  if (date > 0 && title > 0) return PairMethod.DATE_TITLE;
  if (date > 0) return PairMethod.DATE;
  return title > 0 ? PairMethod.TITLE : PairMethod.ORDER;
}

function isConfident(step: MatchStep): boolean {
  return confidenceOf(step.score.value) >= PAIR_MIN_CONFIDENCE;
}

function bracketedByConfidentPairs(steps: readonly Step[], index: number): boolean {
  const confidentWithinRun = (direction: 1 | -1): boolean => {
    for (let at = index + direction; at >= 0 && at < steps.length; at += direction) {
      const step = steps[at];
      if (step === null) return false;
      if (isConfident(step)) return true;
    }
    return false;
  };
  return confidentWithinRun(-1) && confidentWithinRun(1);
}

function pairConfidence(steps: readonly Step[], index: number, step: MatchStep): number | null {
  const confidence = confidenceOf(step.score.value);
  if (confidence >= PAIR_MIN_CONFIDENCE) return confidence;
  const orderOnly =
    step.ours.length === 1 &&
    step.tmdb.length === 1 &&
    confidence >= NEUTRAL_PAIR_CONFIDENCE &&
    bracketedByConfidentPairs(steps, index);
  return orderOnly ? PAIR_MIN_CONFIDENCE : null;
}

interface KeptStep {
  step: MatchStep;
  confidence: number;
  method: PairMethodType;
}

function keptSteps(steps: readonly Step[]): KeptStep[] {
  return steps.flatMap((step, index) => {
    if (step === null) return [];
    const confidence = pairConfidence(steps, index, step);
    if (confidence === null) return [];
    return [{ step, confidence, method: isConfident(step) ? methodOf(step) : PairMethod.ORDER }];
  });
}

function movedSteps(
  scorer: StepScorer,
  ours: readonly EpisodeFeatures[],
  tmdb: readonly EpisodeFeatures[],
  kept: readonly KeptStep[],
): KeptStep[] {
  const pairedOurs = new Set(kept.flatMap(({ step }) => step.ours));
  const pairedTmdb = new Set(kept.flatMap(({ step }) => step.tmdb));
  const tmdbByKey = uniqueIndexByKey(tmdb, (j) => !pairedTmdb.has(j));
  const moved: KeptStep[] = [];
  for (const [key, i] of uniqueIndexByKey(ours, (index) => !pairedOurs.has(index))) {
    const j = tmdbByKey.get(key);
    if (j === undefined) continue;
    const step: MatchStep = { ours: [i], tmdb: [j], score: scorer.single(i, j) };
    if (isConfident(step)) {
      moved.push({ step, confidence: confidenceOf(step.score.value), method: methodOf(step) });
    }
  }
  return moved;
}

function numberedStep(scorer: StepScorer, [i, j]: IndexPair): KeptStep {
  const step: MatchStep = { ours: [i], tmdb: [j], score: scorer.single(i, j) };
  return isConfident(step)
    ? { step, confidence: confidenceOf(step.score.value), method: methodOf(step) }
    : { step, confidence: PAIR_MIN_CONFIDENCE, method: PairMethod.ORDER };
}

function withNumberedSeasons(
  scorer: StepScorer,
  sequence: readonly KeptStep[],
  numbered: readonly IndexPair[],
): KeptStep[] {
  if (numbered.length === 0) return [...sequence];
  const numberedOurs = new Set(numbered.map(([i]) => i));
  const numberedTmdb = new Set(numbered.map(([, j]) => j));
  const untouched = sequence.filter(
    ({ step }) =>
      !step.ours.some((i) => numberedOurs.has(i)) && !step.tmdb.some((j) => numberedTmdb.has(j)),
  );
  return [...untouched, ...numbered.map((pair) => numberedStep(scorer, pair))];
}

export function alignEpisodes<Ours extends AlignableEpisode, Tmdb extends AlignableTmdbEpisode>(
  oursEpisodes: readonly Ours[],
  tmdbEpisodes: readonly Tmdb[],
): EpisodeAlignment<Ours, Tmdb> {
  const ours = [...oursEpisodes].sort(bySeasonAndNumber);
  const tmdb = [...tmdbEpisodes].sort(bySeasonAndNumber);
  const oursFeatures = ours.map(featuresOf);
  const tmdbFeatures = tmdb.map(featuresOf);
  const scorer = new StepScorer(oursFeatures, tmdbFeatures);
  const { steps, oversizedWindows } = alignedSteps(scorer, oursFeatures, tmdbFeatures);
  const kept = keptSteps(steps);
  const sequence = [...kept, ...movedSteps(scorer, oursFeatures, tmdbFeatures, kept)];
  const all = withNumberedSeasons(
    scorer,
    sequence,
    sameShapeSeasonPairs(scorer, oursFeatures, tmdbFeatures),
  ).sort((a, b) => a.step.ours[0] - b.step.ours[0]);

  const pairedTmdb = new Set(all.flatMap(({ step }) => step.tmdb));
  return {
    pairs: all.map(({ step, confidence, method }) => ({
      ours: step.ours.map((i) => ours[i]),
      tmdb: step.tmdb.map((j) => tmdb[j]),
      method,
      confidence,
    })),
    unpairedTmdb: tmdb.filter((_, j) => !pairedTmdb.has(j)),
    oversizedWindows,
  };
}
