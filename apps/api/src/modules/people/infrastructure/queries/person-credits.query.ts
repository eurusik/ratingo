import { Inject, Injectable } from '@nestjs/common';

import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
} from '@/modules/people/domain/types/person-read.types';

import { toPersonCreditView } from '../mappers/person-read.mapper';

import { selectPersonCreditViews } from './shared/person-credit-view.select';
import { buildPersonCreditsConditions } from './shared/person-credits-conditions.builder';
import { buildOrderForCreditViews } from './shared/person-credits-order.builder';

@Injectable()
export class PersonCreditsQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(
    personId: string,
    filter: PersonCreditsFilter,
    today: string,
  ): Promise<PersonCreditsSlice> {
    const rows = await selectPersonCreditViews(this.db)
      .where(buildPersonCreditsConditions(personId, filter, today))
      .orderBy(...buildOrderForCreditViews(filter.sort))
      .limit(filter.limit + 1)
      .offset(filter.offset);

    return {
      items: rows.slice(0, filter.limit).map((row) => toPersonCreditView(row, today)),
      hasMore: rows.length > filter.limit,
    };
  }
}
