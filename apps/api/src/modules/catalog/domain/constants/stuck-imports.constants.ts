export const RECOVER_STUCK_IMPORTS_SCHEDULER_ID = 'recover-stuck-imports';
export const RECOVER_STUCK_IMPORTS_INTERVAL_MS = 900_000;
export const RECOVER_STUCK_IMPORTS_BATCH_SIZE = 100;
export const RECOVER_STUCK_IMPORTS_MIN_AGE_MS = 600_000;
export const RECOVER_STUCK_IMPORTS_DESCRIPTION =
  'Re-queues titles stuck in the importing state with no live import job, and marks them failed when their last import job failed.';
