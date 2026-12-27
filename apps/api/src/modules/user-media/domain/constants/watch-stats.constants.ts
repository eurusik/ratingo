export const WATCH_PERIOD = {
  MONTH: 'month',
  YEAR: 'year',
  ALL: 'all',
} as const;

export type WatchPeriodMode = (typeof WATCH_PERIOD)[keyof typeof WATCH_PERIOD];

export const WATCH_PERIOD_VALUES = Object.values(WATCH_PERIOD);

export const COMPARISON_BASIS = {
  WHOLE: 'whole',
  SAME_DAYS: 'same_days',
} as const;

export type ComparisonBasis = (typeof COMPARISON_BASIS)[keyof typeof COMPARISON_BASIS];

export const COMPARISON_BASIS_VALUES = Object.values(COMPARISON_BASIS);

export const DEFAULT_WATCH_TIME_ZONE = 'Europe/Kyiv';

export const MINUTES_PER_DAY = 24 * 60;

export const AT_ONCE_MIN_EPISODES = 4;

export const LONGEST_SITTING_MINUTES = 4 * 60;

export const MONTH_TITLES_LIMIT = 200;

export const TOP_TITLES_LIMIT = 5;

export const MOST_REWATCHED_LIMIT = 3;

export const WATCH_STATS_ERRORS = {
  PERIOD_KEY: 'at must be YYYY-MM for a month, YYYY for a year, and absent for all time',
} as const;
