import { Inject, Injectable } from '@nestjs/common';

import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { KNOWN_FOR_LIMIT } from '@/modules/people/domain/constants/known-for.constants';
import { PERSON_PAGE_LIMITS } from '@/modules/people/domain/constants/person-page.constants';
import { type PersonCreditView } from '@/modules/people/domain/types/person-read.types';

import { toPersonCreditView } from '../mappers/person-read.mapper';

import { selectPersonCreditViews } from './shared/person-credit-view.select';
import { UNDATED_CREDITS_LAST } from './shared/person-credits-order.builder';
import { upcomingCreditCondition } from './shared/upcoming-credit.condition';

@Injectable()
export class PersonHighlightsQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async comingUp(personId: string, today: string): Promise<PersonCreditView[]> {
    const rows = await selectPersonCreditViews(this.db)
      .where(and(eq(schema.personCredits.personId, personId), upcomingCreditCondition(today)))
      .orderBy(
        UNDATED_CREDITS_LAST,
        asc(schema.personCredits.releaseDate),
        asc(schema.personCredits.id),
      )
      .limit(PERSON_PAGE_LIMITS.COMING_UP);
    return rows.map((row) => toPersonCreditView(row, today));
  }

  async knownFor(personId: string, today: string): Promise<PersonCreditView[]> {
    const rows = await selectPersonCreditViews(this.db)
      .where(
        and(
          eq(schema.personCredits.personId, personId),
          isNotNull(schema.personCredits.knownForRank),
        ),
      )
      .orderBy(asc(schema.personCredits.knownForRank), asc(schema.personCredits.id))
      .limit(KNOWN_FOR_LIMIT);
    return rows.map((row) => toPersonCreditView(row, today));
  }
}
