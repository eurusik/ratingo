import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { addUtcDays } from '@/common/utils/date.util';

import { PERSON_REFRESH_AFTER_DAYS } from '../constants/person-sync.constants';
import { type Person } from '../entities/person';

type PersonSyncMarkers = Pick<Person, 'detailsSyncedAt' | 'creditsSyncedAt' | 'tmdbGoneAt'>;
export type PersonRetryMarkers = PersonSyncMarkers & Pick<Person, 'syncRetryAt'>;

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

export const VIEW_REFRESH = {
  INTERACTIVE: 'interactive',
  BACKGROUND: 'background',
  NONE: 'none',
  SKIPPED_FOR_BOT: 'skipped_for_bot',
} as const;

export type ViewRefresh = (typeof VIEW_REFRESH)[keyof typeof VIEW_REFRESH];

const STORED_PAGE_ONLY_VISITORS: ReadonlySet<VisitorKind> = new Set([
  VISITOR_KIND.AI_TRAINING,
  VISITOR_KIND.OTHER_BOT,
]);

export function isStoredPageOnlyVisitor(visitor: VisitorKind): boolean {
  return STORED_PAGE_ONLY_VISITORS.has(visitor);
}

export function planViewRefresh(
  person: PersonRetryMarkers,
  now: Date,
  visitor: VisitorKind,
): ViewRefresh {
  const needsSync = needsInteractiveSync(person, now);
  if (isStoredPageOnlyVisitor(visitor)) {
    return needsSync ? VIEW_REFRESH.SKIPPED_FOR_BOT : VIEW_REFRESH.NONE;
  }
  if (needsSync) {
    return VIEW_REFRESH.INTERACTIVE;
  }
  return isRefreshDue(person, now) ? VIEW_REFRESH.BACKGROUND : VIEW_REFRESH.NONE;
}
