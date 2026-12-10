import { MS_PER_SECOND } from '@/common/constants';

import { PERSON_TMDB_PAUSE_SECONDS } from '../constants/person-tmdb-budget.constants';

export function pauseSecondsFor(retryAfterMs: number | null): number {
  if (retryAfterMs === null || !Number.isFinite(retryAfterMs)) {
    return PERSON_TMDB_PAUSE_SECONDS.DEFAULT;
  }
  const seconds = Math.ceil(retryAfterMs / MS_PER_SECOND);
  return Math.min(PERSON_TMDB_PAUSE_SECONDS.MAX, Math.max(PERSON_TMDB_PAUSE_SECONDS.MIN, seconds));
}
