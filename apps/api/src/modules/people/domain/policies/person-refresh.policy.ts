import { addUtcDays } from '@/common/utils/date.util';

import { PERSON_REFRESH_AFTER_DAYS } from '../constants/person-sync.constants';
import { type Person } from '../entities/person';

type PersonSyncMarkers = Pick<Person, 'detailsSyncedAt' | 'creditsSyncedAt' | 'tmdbGoneAt'>;

export function needsInteractiveSync(person: PersonSyncMarkers): boolean {
  return (
    person.tmdbGoneAt === null &&
    (person.detailsSyncedAt === null || person.creditsSyncedAt === null)
  );
}

export function isRefreshDue(person: PersonSyncMarkers, now: Date): boolean {
  const lastCheckedAt = person.tmdbGoneAt ?? person.creditsSyncedAt;
  return lastCheckedAt !== null && addUtcDays(lastCheckedAt, PERSON_REFRESH_AFTER_DAYS) <= now;
}
