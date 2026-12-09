import { and, eq, gte, lt, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { PERSON_CREDITS_DECADE } from '@/modules/people/domain/constants/person-page.constants';
import { type PersonCreditsFilter } from '@/modules/people/domain/types/person-read.types';

import { upcomingCreditCondition } from './upcoming-credit.condition';

export function buildPersonCreditsConditions(
  personId: string,
  filter: PersonCreditsFilter,
  today: string,
): SQL {
  const conditions: SQL[] = [
    eq(schema.personCredits.personId, personId),
    sql`${filter.group} = ANY(${schema.personCredits.creditGroups})`,
  ];

  if (filter.type !== undefined) {
    conditions.push(eq(schema.personCredits.mediaType, filter.type));
  }

  if (filter.decade !== undefined) {
    const decadeStart =
      Math.floor(filter.decade / PERSON_CREDITS_DECADE.YEARS) * PERSON_CREDITS_DECADE.YEARS;
    conditions.push(
      gte(schema.personCredits.releaseDate, `${decadeStart}-01-01`),
      lt(schema.personCredits.releaseDate, `${decadeStart + PERSON_CREDITS_DECADE.YEARS}-01-01`),
    );
  }

  if (filter.upcoming) {
    conditions.push(upcomingCreditCondition(today));
  }

  return and(...conditions) as SQL;
}
