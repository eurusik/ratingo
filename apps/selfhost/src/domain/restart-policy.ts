export const RESTART_BASE_DELAY_MS = 1_000;
export const RESTART_MAX_DELAY_MS = 60_000;
export const STABLE_RUN_MS = 5 * 60_000;

export const restartDelayMs = (consecutiveFailures: number): number =>
  Math.min(RESTART_BASE_DELAY_MS * 2 ** Math.max(0, consecutiveFailures - 1), RESTART_MAX_DELAY_MS);

export const nextFailureCount = (previousFailures: number, ranForMs: number): number =>
  ranForMs >= STABLE_RUN_MS ? 1 : previousFailures + 1;
