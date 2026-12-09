import { and, eq, inArray, or, type SQL } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { SEEN_LIBRARY_STATES } from '@/modules/people/domain/constants/person-library.constants';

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
