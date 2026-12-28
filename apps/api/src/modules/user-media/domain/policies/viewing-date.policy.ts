import { MS_PER_DAY } from '@/common/constants';

export const EARLIEST_VIEWING_MS = -2_208_988_800_000;

export const VIEWING_DATE_TOLERANCE_MS = MS_PER_DAY;

export function correctedViewingTimeMs(chosenMs: number, nowMs: number): number | null {
  const isPossible =
    chosenMs >= EARLIEST_VIEWING_MS && chosenMs <= nowMs + VIEWING_DATE_TOLERANCE_MS;
  return isPossible ? Math.min(chosenMs, nowMs) : null;
}
