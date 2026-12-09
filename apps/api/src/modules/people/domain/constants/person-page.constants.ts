export const PERSON_CREDITS_SORT = {
  NEWEST: 'newest',
  OLDEST: 'oldest',
  TOP: 'top',
} as const;

export type PersonCreditsSort = (typeof PERSON_CREDITS_SORT)[keyof typeof PERSON_CREDITS_SORT];

export const PERSON_CREDITS_SORT_VALUES = Object.values(PERSON_CREDITS_SORT);

export const PERSON_PAGE_LIMITS = {
  CREDITS_DEFAULT: 24,
  CREDITS_MAX: 48,
  CREDITS_MAX_OFFSET: 5000,
  COMING_UP: 6,
} as const;

export const PERSON_CREDITS_DECADE = {
  MIN_YEAR: 1870,
  MAX_YEAR: 2100,
  YEARS: 10,
} as const;
