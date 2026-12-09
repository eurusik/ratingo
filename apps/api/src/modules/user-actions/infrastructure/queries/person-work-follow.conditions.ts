import { and, arrayOverlaps, eq, isNull, lt, or, type SQL, type SQLWrapper } from 'drizzle-orm';

import { type MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { PERSON_WORK_KIND } from '@/modules/user-actions/domain/constants/person-work-notification.constants';

const events = schema.personWorkEvents;
const follows = schema.userPersonFollows;

export function announcedEventOfTitle(
  mediaType: MediaType | SQLWrapper,
  titleTmdbId: number | SQLWrapper,
): SQL {
  return and(
    eq(events.mediaType, mediaType),
    eq(events.titleTmdbId, titleTmdbId),
    eq(events.kind, PERSON_WORK_KIND.ANNOUNCED),
  ) as SQL;
}

export function servedPersonOfEvent(): SQL {
  return and(eq(schema.people.id, events.personId), eq(schema.people.isAdult, false)) as SQL;
}

export function followerOfEvent(): SQL {
  return and(
    eq(follows.personId, events.personId),
    lt(follows.createdAt, events.occurredAt),
  ) as SQL;
}

export function followWantsEventGroups(): SQL {
  return or(
    isNull(follows.notifyGroups),
    arrayOverlaps(follows.notifyGroups, events.creditGroups),
  ) as SQL;
}
