import { asc, desc, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import {
  PERSON_CREDITS_SORT,
  type PersonCreditsSort,
} from '@/modules/people/domain/constants/person-page.constants';

export const UNDATED_CREDITS_LAST = sql`(${schema.personCredits.releaseDate} IS NULL)`;

export const BY_CREDIT_KEY: SQL[] = [
  asc(schema.personCredits.mediaType),
  asc(schema.personCredits.titleTmdbId),
];

export function buildOrderForCreditViews(sort: PersonCreditsSort): SQL[] {
  return [UNDATED_CREDITS_LAST, ...primaryOrder(sort), ...BY_CREDIT_KEY];
}

function primaryOrder(sort: PersonCreditsSort): SQL[] {
  switch (sort) {
    case PERSON_CREDITS_SORT.OLDEST:
      return [asc(schema.personCredits.releaseDate)];
    case PERSON_CREDITS_SORT.TOP:
      return [
        sql`(${schema.mediaItems.id} IS NULL)`,
        sql`${schema.mediaStats.qualityScore} DESC NULLS LAST`,
        sql`${schema.personCredits.voteCount} DESC NULLS LAST`,
      ];
    case PERSON_CREDITS_SORT.NEWEST:
      return [desc(schema.personCredits.releaseDate)];
  }
}
