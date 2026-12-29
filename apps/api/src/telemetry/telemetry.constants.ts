export const METER_NAME = 'ratingo';
export const HEALTH_PATH_PREFIX = '/api/health';
export const HTTP_REQUEST_DURATION_METRIC = 'app.http.request.duration';
export const QUEUE_JOBS_METRIC = 'app.queue.jobs';
export const QUEUE_JOB_STATES = ['waiting', 'active', 'delayed', 'failed', 'prioritized'] as const;
export const QUEUE_JOB_DURATION_METRIC = 'app.queue.job.duration';
export const QUEUE_JOB_DURATION_BUCKETS_SECONDS = [
  0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600,
];
export const QUEUE_JOB_RESULT = {
  COMPLETED: 'completed',
  RETRIED: 'retried',
  FAILED: 'failed',
} as const;
export type QueueJobResult = (typeof QUEUE_JOB_RESULT)[keyof typeof QUEUE_JOB_RESULT];
export const IMPORT_LINK_SWEEP_METRIC = 'app.import.link.sweep';
export const PEOPLE_ENRICHMENT_METRIC = 'app.people.enrichment';
export const PEOPLE_DOC_WRITE_METRIC = 'app.people.doc_write';
export const PEOPLE_DOC_BACKFILL_METRIC = 'app.people.doc_backfill';
export const PEOPLE_DOC_SHADOW_METRIC = 'app.people.doc_shadow';
export const PEOPLE_STUB_SHADOW_METRIC = 'app.people.stub_shadow';
export const PEOPLE_STUB_CLEANUP_METRIC = 'app.people.stub_cleanup';
export const CATALOG_CREDITS_STUB_SHADOW_METRIC = 'app.catalog.credits_stub_shadow';
export const SNAPSHOTS_RETENTION_METRIC = 'app.snapshots.retention';
export const CATALOG_POLICY_EVALUATIONS_PRUNED_METRIC = 'app.catalog_policy.evaluations_pruned';
export const CATALOG_POLICY_RUNS_SUPERSEDED_METRIC = 'app.catalog_policy.runs_superseded';
export const EPISODE_ALIGNMENT_COVERAGE_METRIC = 'app.episode_alignment.coverage';
export const EPISODE_ALIGNMENT_COVERAGE_BUCKETS = [0.25, 0.5, 0.6, 0.75, 0.9, 0.99, 1];
export const SERVICE_NAME_BY_ROLE = {
  api: 'ratingo-api',
  worker: 'ratingo-worker',
  all: 'ratingo-api',
} as const;
export const API_KEY_STATUS_METRIC = 'app.api_key.status';
export const API_KEY_PROBE_LATENCY_METRIC = 'app.api_key.probe.latency';
export const API_KEY_LAST_CHECKED_METRIC = 'app.api_key.last_checked';
export const EXTERNAL_API_FAILURES_METRIC = 'app.external_api.failures';
export const TRAKT_ANTICIPATED_FETCHED_METRIC = 'app.trakt.anticipated.fetched';
export const OVERRIDES_ACTIVE_METRIC = 'app.overrides.active';
export const OVERRIDES_DETACHED_METRIC = 'app.overrides.detached';
export const OVERRIDES_DRIFT_METRIC = 'app.overrides.drift';
export const SCHEDULER_LAST_RUN_METRIC = 'app.scheduler.last_run_timestamp_seconds';
export const SCHEDULER_NEXT_RUN_METRIC = 'app.scheduler.next_run_timestamp_seconds';
export const SCHEDULER_RUN_RESULT = {
  SUCCESS: 'success',
  FAILURE: 'failure',
} as const;
export type SchedulerRunResult = (typeof SCHEDULER_RUN_RESULT)[keyof typeof SCHEDULER_RUN_RESULT];
export const SCHEDULER_KEY_SEPARATOR = ':';
export const SCHEDULER_RUN_KEY_SEPARATOR = '|';
export const MS_PER_SECOND = 1000;
