export const PERSON_DOCUMENT_SCHEMA_VERSION = 1;

export const PEOPLE_DOCS_READ_MODE = {
  OFF: 'off',
  SHADOW: 'shadow',
  ON: 'on',
} as const;

export type PeopleDocsReadMode = (typeof PEOPLE_DOCS_READ_MODE)[keyof typeof PEOPLE_DOCS_READ_MODE];

export const PEOPLE_DOCS_READ_MODE_VALUES: readonly string[] = Object.values(PEOPLE_DOCS_READ_MODE);

export const DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE = 0.05;

export const PERSON_DOCUMENT_SAVE = {
  SAVED: 'saved',
  UNCHANGED: 'unchanged',
  TOO_LARGE: 'too_large',
} as const;

export type PersonDocumentSave = (typeof PERSON_DOCUMENT_SAVE)[keyof typeof PERSON_DOCUMENT_SAVE];

export const PERSON_DOCUMENT_WRITE_OUTCOME = {
  ...PERSON_DOCUMENT_SAVE,
  FAILED: 'failed',
} as const;

export type PersonDocumentWriteOutcome =
  (typeof PERSON_DOCUMENT_WRITE_OUTCOME)[keyof typeof PERSON_DOCUMENT_WRITE_OUTCOME];

export const PERSON_DOC_BACKFILL_VERSION = 1;

export const PERSON_DOC_BACKFILL_BATCH_SIZE = 200;

export const PERSON_DOC_BACKFILL_PROGRESS_EVERY_BATCHES = 50;

export const PERSON_DOC_BACKFILL_OUTCOME = {
  WRITTEN: 'written',
  TOO_LARGE: 'too_large',
} as const;

export type PersonDocBackfillOutcome =
  (typeof PERSON_DOC_BACKFILL_OUTCOME)[keyof typeof PERSON_DOC_BACKFILL_OUTCOME];

export const PERSON_DOC_SHADOW_SURFACE = {
  PAGE: 'page',
  CREDITS: 'credits',
  PROGRESS: 'progress',
} as const;

export type PersonDocShadowSurface =
  (typeof PERSON_DOC_SHADOW_SURFACE)[keyof typeof PERSON_DOC_SHADOW_SURFACE];

export const PERSON_DOC_SHADOW_OUTCOME = {
  MATCH: 'match',
  MISMATCH: 'mismatch',
  DOC_MISSING: 'doc_missing',
  FAILED: 'failed',
} as const;

export type PersonDocShadowOutcome =
  (typeof PERSON_DOC_SHADOW_OUTCOME)[keyof typeof PERSON_DOC_SHADOW_OUTCOME];

export const PERSON_DOC_SHADOW_MAX_RUNNING = 4;
