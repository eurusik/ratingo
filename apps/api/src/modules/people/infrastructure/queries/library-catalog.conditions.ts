import { and, eq, inArray, isNull, or, type SQL } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { SEEN_LIBRARY_STATES } from '@/modules/people/domain/constants/person-library.constants';

const READY_STATUS = 'ready';

export function catalogMatchOf(credit: typeof schema.personCredits): SQL {
  return and(
    eq(schema.mediaItems.type, credit.mediaType),
    eq(schema.mediaItems.tmdbId, credit.titleTmdbId),
    isNull(schema.mediaItems.deletedAt),
    eq(schema.mediaItems.ingestionStatus, READY_STATUS),
  ) as SQL;
}

export function seenStateOf(credit: typeof schema.personCredits): SQL {
  const movieStates = SEEN_LIBRARY_STATES[MediaType.MOVIE];
  const showStates = SEEN_LIBRARY_STATES[MediaType.SHOW];
  return or(
    and(
      eq(credit.mediaType, MediaType.MOVIE),
      inArray(schema.userMediaState.state, [...movieStates]),
    ),
    and(
      eq(credit.mediaType, MediaType.SHOW),
      inArray(schema.userMediaState.state, [...showStates]),
    ),
  ) as SQL;
}
