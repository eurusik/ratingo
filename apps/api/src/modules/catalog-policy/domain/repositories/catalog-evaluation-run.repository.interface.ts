/**
 * Catalog Evaluation Run Repository Interface
 *
 * Manages evaluation run persistence and progress tracking.
 * Supports two-phase policy activation flow (Prepare → Promote).
 */

import { type EvaluationContextType, type RunStatusType } from '../constants/evaluation.constants';
import {
  type AggregatedCounters,
  type RunAnomaly,
  type RunCancellation,
  type RunProgressCounters,
} from '../types';

export const CATALOG_EVALUATION_RUN_REPOSITORY = Symbol('CATALOG_EVALUATION_RUN_REPOSITORY');

/** Represents an evaluation run with progress counters and metadata. */
export interface CatalogEvaluationRun {
  id: string;
  policyVersion: number;
  status: RunStatusType;
  startedAt: Date;
  finishedAt: Date | null;
  cursor: string | null;
  targetPolicyId: string | null;
  targetPolicyVersion: number | null;
  /** Version of active policy when run was created (for diff calculation). */
  baselinePolicyVersion: number | null;
  totalReadySnapshot: number;
  snapshotCutoff: Date | null;
  processed: number;
  eligible: number;
  ineligible: number;
  errors: number;
  errorSample: ErrorSample[];
  promotedAt: Date | null;
  promotedBy: string | null;
}

/** Error sample captured during evaluation. */
interface ErrorSample {
  mediaItemId: string;
  error: string;
  stack?: string;
  timestamp: string;
}

export interface CreateRunInput {
  targetPolicyId: string;
  targetPolicyVersion: number;
  baselinePolicyVersion: number | null;
  totalReadySnapshot: number;
  snapshotCutoff: Date;
}

export interface UpdateRunInput {
  status?: RunStatusType;
  finishedAt?: Date;
  cursor?: string;
  processed?: number;
  eligible?: number;
  ineligible?: number;
  errors?: number;
  errorSample?: ErrorSample[];
  promotedAt?: Date;
  promotedBy?: string;
}

export interface IncrementCountersInput {
  processed?: number;
  eligible?: number;
  ineligible?: number;
  errors?: number;
}

export interface ICatalogEvaluationRunRepository {
  /** Creates a new evaluation run. */
  create(input: CreateRunInput): Promise<CatalogEvaluationRun>;

  /** Finds a run by ID. */
  findById(id: string): Promise<CatalogEvaluationRun | null>;

  /** Updates run fields. */
  update(id: string, updates: UpdateRunInput): Promise<void>;

  /** Atomically increments counters (prevents race conditions). */
  incrementCounters(id: string, increments: IncrementCountersInput): Promise<void>;

  /** Records error atomically: increments counter AND appends to sample. */
  recordError(id: string, error: ErrorSample): Promise<void>;

  /** Finds runs by target policy ID, ordered by startedAt desc. */
  findByPolicyId(policyId: string): Promise<CatalogEvaluationRun[]>;

  /** Finds runs by status, ordered by startedAt desc. */
  findByStatus(status: string): Promise<CatalogEvaluationRun[]>;

  findByStatuses(statuses: readonly RunStatusType[]): Promise<CatalogEvaluationRun[]>;

  /** Returns all runs with pagination, ordered by startedAt desc. */
  findAll(options?: { limit?: number; offset?: number }): Promise<CatalogEvaluationRun[]>;

  /**
   * Aggregates item-level counters from evaluations table for a specific run.
   * An item is `processed` only when it has an evaluation in every `requiredContexts`
   * (or in at least one context when omitted). Also returns the number of completed
   * (item, context) evaluations for completion checks.
   */
  aggregateCounters(
    runId: string,
    requiredContexts?: readonly EvaluationContextType[],
  ): Promise<RunProgressCounters>;

  /**
   * Syncs cached counters with actual aggregated values.
   * Aggregates from evaluations table and updates the run.
   */
  syncRunCounters(
    runId: string,
    requiredContexts?: readonly EvaluationContextType[],
  ): Promise<AggregatedCounters>;

  /**
   * Finds runs that are RUNNING and started before the cutoff date.
   * Used to detect stale runs that may need finalization.
   */
  findStaleRunning(cutoff: Date): Promise<Array<{ id: string }>>;

  /**
   * Records an anomaly in the run's errorSample.
   * Used for tracking issues like processed > total.
   */
  recordAnomaly(runId: string, anomaly: RunAnomaly): Promise<void>;

  /**
   * Atomically transitions a run from RUNNING to PREPARED.
   * Uses WHERE guard to prevent race conditions.
   * @returns true if transition succeeded, false if already transitioned
   */
  transitionToPrepared(runId: string, counters: AggregatedCounters): Promise<boolean>;

  /**
   * Atomically transitions a run to CANCELLED only if its current status is in `fromStatuses`.
   * Prevents overwriting a terminal state (e.g. PROMOTED) after a stale read.
   * @returns true if the run was cancelled, false if its status no longer allowed cancellation
   */
  transitionToCancelled(runId: string, fromStatuses: readonly RunStatusType[]): Promise<boolean>;

  cancelSuperseded(runId: string, cancellation: RunCancellation): Promise<boolean>;
}
