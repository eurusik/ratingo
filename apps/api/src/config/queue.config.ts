/**
 * Queue Worker Configuration
 *
 * Centralized lock settings for BullMQ workers.
 * lockDuration must exceed the longest expected job duration to prevent
 * "Missing lock" errors and job double-processing.
 *
 * BullMQ auto-calculates lockRenewTime as lockDuration/2.
 */

/**
 * Worker lock configuration interface.
 */
export interface WorkerLockConfig {
  /** Lock duration in milliseconds. Must exceed longest expected job duration. */
  lockDuration: number;
}

/**
 * Worker rate limiter configuration interface (BullMQ limiter).
 * Uses Redis to control job throughput across all workers.
 */
export interface WorkerLimiterConfig {
  /** Maximum number of jobs to process within the duration window. */
  max: number;
  /** Duration window in milliseconds. */
  duration: number;
}

/**
 * Queue-specific worker configurations.
 *
 * Values are based on analysis of job characteristics:
 * - ingestion: HTTP calls to TMDB, Trakt, OMDb, TVMaze with concurrency=5
 * - catalogPolicy: Policy evaluation + batch dispatch, concurrency=1
 * - stats: Drop-off analysis with Trakt rate limiting, concurrency=1
 */
export const WORKER_CONFIG = {
  /**
   * Ingestion queue worker config.
   * Jobs: sync-movie, sync-show, sync-trending-*, sync-snapshots, etc.
   * Duration: 1-60+ seconds (HTTP calls to 4+ external APIs)
   *
   * Rate limiter: 30 jobs/min to prevent Trakt API 429 errors.
   * Math: client Trakt limiter caps at 2 req/s = 120 calls/min. Each job
   * makes ~4 Trakt calls → 120 ÷ 4 = 30 jobs/min.
   */
  ingestion: {
    lockDuration: 120_000, // 2 minutes
    limiter: {
      max: 30, // 30 jobs per minute
      duration: 60_000, // 1 minute window
    },
  },

  /**
   * Backfill queue worker config.
   * Jobs: backfill-alt-titles-item, backfill-imdb-item, backfill-episode-details-item (TMDB-only — no Trakt/OMDb/TVMaze).
   * Duration: 200-2000ms (TMDB calls + DB update)
   *
   * TMDB calls per job: one for alt-titles and imdb. Episode details makes one uk-UA call per
   * 20 seasons with gaps, plus one en-US call per 20 seasons TMDB counts differently (common
   * for airing seasons): 1-2 calls for almost every show, 4 for a show past 20 seasons.
   *
   * Higher throughput than ingestion: TMDB allows ~40-50 req/s.
   * The limiter caps jobs at 600/min (10/sec): 10-20 req/s in practice, 40 req/s only if every
   * job were a 20+ season show with renumbered seasons.
   */
  backfill: {
    lockDuration: 30_000, // 30 seconds (short jobs)
    limiter: {
      max: 600, // 600 jobs per minute (~10/sec, well within TMDB 40/sec)
      duration: 60_000,
    },
  },

  /**
   * Ratings backfill queue worker config.
   * Jobs: backfill-mdblist-ratings-item (MDBList only).
   * Duration: 300-1500ms (single MDBList API call + DB update).
   *
   * Strict limiter: MDBList free tier is 1000 requests/day. Cap at 40/hour
   * (~960/day with a safety margin) so overall daily budget is not exhausted
   * before reset at 00:00 UTC. Concurrency=1 because there is no parallel
   * throughput benefit — every job consumes a scarce quota unit.
   */
  ratingsBackfill: {
    lockDuration: 30_000, // 30 seconds
    limiter: {
      max: 40, // 40 jobs per hour
      duration: 3_600_000, // 1 hour window
    },
  },

  titleCredits: {
    lockDuration: 60_000,
    limiter: {
      max: 120,
      duration: 60_000,
    },
  },

  titleRefresh: {
    lockDuration: 120_000,
  },

  /**
   * Catalog policy queue worker config.
   * Jobs: re-evaluate-all, evaluate-catalog-item, watchdog
   * Duration: 100ms-30s (policy evaluation + DB writes)
   */
  catalogPolicy: {
    lockDuration: 60_000, // 1 minute
  },

  /**
   * Stats queue worker config.
   * Jobs: sync-trending, analyze-drop-off, backfill-watchers-chunk
   * Duration: 2-180+ seconds (I/O bound with Trakt rate limits)
   */
  stats: {
    lockDuration: 180_000, // 3 minutes
  },
} as const satisfies Record<string, WorkerLockConfig & { limiter?: WorkerLimiterConfig }>;
