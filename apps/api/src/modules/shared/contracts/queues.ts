/**
 * Queue name for ingestion tasks (Trakt/OMDb/TVMaze — rate-limited).
 */
export const INGESTION_QUEUE = 'ingestion';

/**
 * Queue name for backfill tasks (TMDB-only — high throughput).
 * Separated from ingestion queue to avoid Trakt rate limiter bottleneck.
 */
export const BACKFILL_QUEUE = 'backfill';

/**
 * Queue name for external ratings backfill (MDBList and similar
 * low-quota providers — strict rate limiting, long-running drain).
 *
 * Separated from BACKFILL_QUEUE because MDBList free tier is capped at
 * 1000 requests/day; cannot share the TMDB-tuned 600/min limiter.
 */
export const RATINGS_BACKFILL_QUEUE = 'ratings-backfill';

export const USER_NOTIFICATIONS_QUEUE = 'user-notifications';

export const TITLE_CREDITS_QUEUE = 'title-credits';

export const TITLE_REFRESH_QUEUE = 'title-refresh';

/**
 * Shared default job options for both ingestion and backfill queues.
 * Backfill queue overrides `removeOnComplete` for higher observability.
 */
export const DEFAULT_INGESTION_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 2000 },
  removeOnComplete: 100,
  removeOnFail: 50,
} as const;

export const TITLE_CREDITS_JOB_OPTIONS = {
  ...DEFAULT_INGESTION_JOB_OPTIONS,
  removeOnFail: 500,
} as const;

const TITLE_REFRESH_RESULT_LIFETIME = { age: 3600, count: 1000 } as const;

export const TITLE_REFRESH_JOB_OPTIONS = {
  attempts: 1,
  removeOnComplete: TITLE_REFRESH_RESULT_LIFETIME,
  removeOnFail: TITLE_REFRESH_RESULT_LIFETIME,
} as const;
