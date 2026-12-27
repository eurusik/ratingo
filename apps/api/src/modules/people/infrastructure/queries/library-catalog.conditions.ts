import { and, eq, inArray, or, sql, type SQL } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import {
  LIBRARY_STATE,
  type LibraryState,
  SEEN_LIBRARY_STATES,
} from '@/modules/people/domain/constants/person-library.constants';

const { userMediaState, userViewings } = schema;

export const libraryState = sql<LibraryState | null>`CASE
  WHEN EXISTS (
    SELECT 1 FROM ${userViewings} rewatch
    WHERE rewatch.user_id = ${userMediaState.userId}
      AND rewatch.media_item_id = ${userMediaState.mediaItemId}
      AND rewatch.status = 'active'
  ) THEN ${LIBRARY_STATE.COMPLETED}
  ELSE ${userMediaState.state}
END`;

export function seenStateOf(credit: typeof schema.personCredits): SQL {
  const movieStates = SEEN_LIBRARY_STATES[MediaType.MOVIE];
  const showStates = SEEN_LIBRARY_STATES[MediaType.SHOW];
  return or(
    and(eq(credit.mediaType, MediaType.MOVIE), inArray(libraryState, [...movieStates])),
    and(eq(credit.mediaType, MediaType.SHOW), inArray(libraryState, [...showStates])),
  ) as SQL;
}
