export const BIOGRAPHY_LANGUAGE = {
  UKRAINIAN: 'uk',
  ENGLISH: 'en',
} as const;

export const BIOGRAPHY_SOURCE = {
  TMDB: 'tmdb',
  WIKIPEDIA: 'wikipedia',
} as const;

export type BiographySource = (typeof BIOGRAPHY_SOURCE)[keyof typeof BIOGRAPHY_SOURCE];

export const BIOGRAPHY_SOURCE_VALUES = Object.values(BIOGRAPHY_SOURCE);

export const WIKIDATA_ID_PATTERN = /^Q[1-9]\d*$/;

export const WIKIPEDIA_BIOGRAPHY_OUTCOME = {
  FOUND: 'found',
  ABSENT: 'absent',
  UNKNOWN: 'unknown',
} as const;

export const WIKIPEDIA_MIN_TIME_LEFT_MS = 1_500;

export const WIKIPEDIA_DEFERRAL_REASON = {
  NOT_ENOUGH_TIME: 'not_enough_time',
  RAN_OUT_OF_TIME: 'ran_out_of_time',
} as const;

export type WikipediaDeferralReason =
  (typeof WIKIPEDIA_DEFERRAL_REASON)[keyof typeof WIKIPEDIA_DEFERRAL_REASON];
