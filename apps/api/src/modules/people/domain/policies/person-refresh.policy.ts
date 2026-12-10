import { addUtcDays } from '@/common/utils/date.util';

import { PERSON_REFRESH_AFTER_DAYS } from '../constants/person-sync.constants';
import { type Person } from '../entities/person';

type PersonSyncMarkers = Pick<Person, 'detailsSyncedAt' | 'creditsSyncedAt' | 'tmdbGoneAt'>;
type PersonRetryMarkers = PersonSyncMarkers & Pick<Person, 'syncRetryAt'>;

function isInBackoff(person: Pick<Person, 'syncRetryAt'>, now: Date): boolean {
  return person.syncRetryAt !== null && person.syncRetryAt > now;
}

export function needsInteractiveSync(person: PersonRetryMarkers, now: Date): boolean {
  return (
    person.tmdbGoneAt === null &&
    !isInBackoff(person, now) &&
    (person.detailsSyncedAt === null || person.creditsSyncedAt === null)
  );
}

export function isRefreshDue(person: PersonSyncMarkers, now: Date): boolean {
  const lastCheckedAt = person.tmdbGoneAt ?? person.creditsSyncedAt;
  return lastCheckedAt !== null && addUtcDays(lastCheckedAt, PERSON_REFRESH_AFTER_DAYS) <= now;
}
