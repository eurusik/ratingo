import { MS_PER_MINUTE } from '@/common/constants';

import { PERSON_SYNC_RETRY_BACKOFF } from '../constants/person-sync.constants';

const BACKOFF_GROWTH = 2;

export function syncRetryDelayMs(failCount: number): number {
  const { BASE_MINUTES, MAX_MINUTES } = PERSON_SYNC_RETRY_BACKOFF;
  const doublings = Math.max(failCount - 1, 0);
  return Math.min(BASE_MINUTES * BACKOFF_GROWTH ** doublings, MAX_MINUTES) * MS_PER_MINUTE;
}
