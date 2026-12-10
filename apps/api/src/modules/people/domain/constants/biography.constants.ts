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
