export const IMPORT_BATCH_STATUS = {
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;
export type ImportBatchStatus = (typeof IMPORT_BATCH_STATUS)[keyof typeof IMPORT_BATCH_STATUS];

export const IMPORT_PENDING_STATUS = {
  PENDING: 'pending',
  RESOLVING: 'resolving',
  INGESTING: 'ingesting',
  LINKING: 'linking',
  DONE: 'done',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;
export type ImportPendingItemStatus =
  (typeof IMPORT_PENDING_STATUS)[keyof typeof IMPORT_PENDING_STATUS];

export const IMPORT_PENDING_FAILURE = {
  TMDB_NOT_FOUND: 'tmdb_not_found',
  INGEST_FAILED: 'ingest_failed',
  LINK_FAILED: 'link_failed',
  NOT_SEARCHABLE: 'not_searchable',
} as const;
export type ImportPendingFailure =
  (typeof IMPORT_PENDING_FAILURE)[keyof typeof IMPORT_PENDING_FAILURE];

export const MAX_PENDING_ITEMS_PER_BATCH = 500;

/** Maximum number of recent batches returned by getUserBatches(). */
export const USER_BATCHES_LIMIT = 10;

export const LINK_PENDING_IMPORTS_SCHEDULER_ID = 'link-pending-imports';
export const LINK_PENDING_IMPORTS_INTERVAL_MS = 120_000;
export const LINK_PENDING_IMPORTS_DESCRIPTION =
  'Links imported watch history items to catalog titles once those titles are ingested, and notifies users whose finished imports left titles to review.';
export const LINK_PENDING_IMPORTS_MIN_AGE_MS = 120_000;
export const LINK_PENDING_IMPORTS_STALE_LINKING_MS = 600_000;
export const LINK_PENDING_IMPORTS_INGEST_TIMEOUT_MS = 86_400_000;
export const LINK_PENDING_IMPORTS_BATCH_SIZE = 200;

export const IMPORT_PENDING_REPOSITORY = Symbol('IMPORT_PENDING_REPOSITORY');

export const IMPORT_STALLED_AFTER_MS = 2 * LINK_PENDING_IMPORTS_INGEST_TIMEOUT_MS;
export const IMPORT_SWEEP_MIN_AGE_MS = LINK_PENDING_IMPORTS_MIN_AGE_MS;
export const IMPORT_COMPLETION_USERS_PER_SWEEP = 50;
