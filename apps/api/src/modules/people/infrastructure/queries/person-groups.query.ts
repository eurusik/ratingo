import { Inject, Injectable } from '@nestjs/common';

import { count, eq, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type PersonGroupSummary } from '@/modules/people/domain/types/person-read.types';

import { toPersonGroupSummaries } from '../mappers/person-read.mapper';

import { readyCatalogTitleOfCredit } from './shared/catalog-title.conditions';
import { upcomingCreditCondition } from './shared/upcoming-credit.condition';

@Injectable()
export class PersonGroupsQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(personId: string, today: string): Promise<PersonGroupSummary[]> {
    const exploded = this.db
      .select({
        group: sql<string>`unnest(${schema.personCredits.creditGroups})`.as('credit_group'),
        mediaType: schema.personCredits.mediaType,
        isUpcoming: sql<boolean>`${upcomingCreditCondition(today)}`.as('is_upcoming'),
      })
      .from(schema.personCredits)
      .leftJoin(schema.mediaItems, readyCatalogTitleOfCredit(schema.personCredits))
      .leftJoin(schema.movies, eq(schema.movies.mediaItemId, schema.mediaItems.id))
      .leftJoin(schema.shows, eq(schema.shows.mediaItemId, schema.mediaItems.id))
      .where(eq(schema.personCredits.personId, personId))
      .as('exploded_credits');

    const rows = await this.db
      .select({
        group: exploded.group,
        total: count(),
        movies:
          sql<number>`count(*) filter (where ${exploded.mediaType} = ${MediaType.MOVIE})`.mapWith(
            Number,
          ),
        shows:
          sql<number>`count(*) filter (where ${exploded.mediaType} = ${MediaType.SHOW})`.mapWith(
            Number,
          ),
        upcoming: sql<number>`count(*) filter (where ${exploded.isUpcoming})`.mapWith(Number),
      })
      .from(exploded)
      .groupBy(exploded.group);

    return toPersonGroupSummaries(rows);
  }
}
