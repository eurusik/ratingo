/**
 * Catalog Policy Constants
 *
 * Queue and job type definitions for background processing.
 */

/**
 * Queue name for catalog policy background jobs.
 */
export const CATALOG_POLICY_QUEUE = 'catalog-policy-queue';

/**
 * Job types for the catalog policy queue.
 */
export const CATALOG_POLICY_JOBS = {
  RE_EVALUATE_ALL: 're-evaluate-all',
  EVALUATE_CATALOG_ITEM: 'evaluate-catalog-item',
  WATCHDOG: 'watchdog',
  PRUNE_EVALUATIONS: 'prune-evaluations',
} as const;

export const PRUNE_EVALUATIONS_JOB_ID = {
  ON_START: 'prune-evaluations_on-start',
  afterPromotion: (runId: string) => `prune-evaluations_after-promotion_${runId}`,
} as const;

const PRUNE_EVALUATIONS_MAX_ATTEMPTS = 3;
const PRUNE_EVALUATIONS_BACKOFF_DELAY_MS = 60_000;

export const PRUNE_EVALUATIONS_JOB_OPTIONS = {
  attempts: PRUNE_EVALUATIONS_MAX_ATTEMPTS,
  backoff: { type: 'exponential' as const, delay: PRUNE_EVALUATIONS_BACKOFF_DELAY_MS },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

/**
 * Retry configuration for EVALUATE_CATALOG_ITEM jobs.
 * Evaluation errors are rethrown so BullMQ retries; the error is recorded on the run
 * only on the final attempt (see EvaluateItemHandler).
 */
const EVALUATE_ITEM_JOB_MAX_ATTEMPTS = 3;
const EVALUATE_ITEM_JOB_BACKOFF_DELAY_MS = 2000;

export const EVALUATE_ITEM_JOB_OPTIONS = {
  attempts: EVALUATE_ITEM_JOB_MAX_ATTEMPTS,
  backoff: {
    type: 'exponential' as const,
    delay: EVALUATE_ITEM_JOB_BACKOFF_DELAY_MS,
  },
} as const;

/**
 * Trending gate thresholds for public catalog.
 * Content must pass at least one of these to appear in trending.
 */
export const TRENDING_GATE = {
  /** Minimum freshness score (0-100). New content released within ~6 months. */
  MIN_FRESHNESS_SCORE: 50,
  /** Minimum active watchers count. Content being actively watched. */
  MIN_WATCHERS_COUNT: 10,
} as const;

/**
 * Policy status values for presentation layer.
 */
export const PolicyStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type PolicyStatusType = (typeof PolicyStatus)[keyof typeof PolicyStatus];
