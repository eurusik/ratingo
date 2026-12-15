export const EPISODE_ALIGNMENT_VERSION = 1;

export const PairMethod = {
  DATE_TITLE: 'date_title',
  DATE: 'date',
  TITLE: 'title',
  ORDER: 'order',
  SEGMENTS: 'segments',
  TWO_PART: 'two_part',
} as const;
export type PairMethodType = (typeof PairMethod)[keyof typeof PairMethod];

export const PAIR_MIN_CONFIDENCE = 0.7;
export const MAX_PAIR_CONFIDENCE = 0.99;
export const NEUTRAL_PAIR_CONFIDENCE = 0.5;
export const SCORE_PER_CONFIDENCE = 4;

export const SAME_DAY_AIR_GAP_DAYS = 1.5;
export const DRIFTED_AIR_GAP_DAYS = 8;
export const UNRELATED_AIR_GAP_DAYS = 31;
export const DAYS_PER_YEAR_ONLY_DATE = 366;

export const Evidence = {
  SAME_DAY: 1,
  DRIFTED_DATE: 0.5,
  DISTANT_DATE: -2,
  STRONG_TITLE: 1,
  WEAK_TITLE: 0.6,
  CONTRADICTING_TITLE: -0.4,
  SAME_SEASON_NUMBER: 0.3,
  RUNTIME_FIT: 0.2,
  RUNTIME_MISFIT: -0.2,
  MERGED_STEP: 0.3,
} as const;

export const SKIP_EPISODE_COST = 0.5;
export const RUNTIME_FIT_RATIO = 0.8;
export const RUNTIME_MISFIT_RATIO = 0.5;
export const MAX_SEGMENTS_PER_EPISODE = 3;
export const TWO_PART_EPISODES = 2;
export const MIN_ANCHOR_TITLE_LENGTH = 4;
export const ALIGNMENT_GAP_CELL_LIMIT = 1_000_000;

export const STRONG_TITLE_SIMILARITY = 0.85;
export const WEAK_TITLE_SIMILARITY = 0.6;
export const CONTRADICTING_TITLE_SIMILARITY = 0.3;

export const PAIR_METHODS = Object.values(PairMethod);
