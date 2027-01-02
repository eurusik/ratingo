export const ENTITY_DOC_KIND = {
  PERSON: 'person',
  MOVIE_STILLS: 'movie_stills',
  SHOW_STILLS: 'show_stills',
} as const;

export type EntityDocKind = (typeof ENTITY_DOC_KIND)[keyof typeof ENTITY_DOC_KIND];

export const ENTITY_DOC_KIND_VALUES: readonly string[] = Object.values(ENTITY_DOC_KIND);

export const ENTITY_DOC_WRITE_OUTCOME = {
  WRITTEN: 'written',
  NOT_CHANGED: 'not_changed',
  TOO_LARGE: 'too_large',
} as const;

export type EntityDocWriteOutcome =
  (typeof ENTITY_DOC_WRITE_OUTCOME)[keyof typeof ENTITY_DOC_WRITE_OUTCOME];

export const ENTITY_DOC_MAX_COMPRESSED_BYTES = 512 * 1024;

export const ENTITY_DOC_SEEN_REFRESH_HOURS = 24;

export const ENTITY_DOC_FETCHED_AT_REFRESH_DAYS = 7;

export const ENTITY_DOC_WRITE_CHUNK_SIZE = 500;

export const ENTITY_DOCS_SELFHOST_BUDGET_BYTES = 200 * 1024 * 1024;

export const ENTITY_DOCS_EVICTION_CRON = '20 3 * * *';
