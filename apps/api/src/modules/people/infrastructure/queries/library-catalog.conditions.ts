import { and, eq, gte, inArray, isNull, or, type SQL } from 'drizzle-orm';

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

export function upcomingCreditOf(credit: typeof schema.personCredits, today: string): SQL {
  const todayStart = new Date(`${today}T00:00:00.000Z`);
  return or(
    gte(credit.releaseDate, today),
    and(
      isNull(credit.releaseDate),
      or(
        isNull(schema.mediaItems.id),
        isNull(schema.mediaItems.releaseDate),
        gte(schema.mediaItems.releaseDate, todayStart),
      ),
    ),
  ) as SQL;
}
