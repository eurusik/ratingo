import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';
import { UPCOMING_CANDIDATE_LIMIT } from '@/modules/people/domain/constants/person-library.constants';
import {
  type GroupTotals,
  type PersonLibraryCredit,
  type PersonLibraryTotals,
} from '@/modules/people/domain/entities/person-library';
import { type UpcomingCreditCandidate } from '@/modules/people/domain/entities/person-upcoming';
import { type IPersonLibraryRepository } from '@/modules/people/domain/repositories/person-library.repository.interface';

import {
  toLibraryCredit,
  toUpcomingCandidate,
  type PersonLibraryCreditRow,
  type UpcomingCandidateRow,
} from '../mappers/person-library.mapper';
import { seenStateOf } from '../queries/library-catalog.conditions';
import { notIneligibleCatalogTitle } from '../queries/shared/catalog-eligibility.condition';
import { readyCatalogTitleOfCredit } from '../queries/shared/catalog-title.conditions';
import { matchesFollowedRoles } from '../queries/shared/followed-roles.condition';
import { upcomingCreditCondition } from '../queries/shared/upcoming-credit.condition';

type GroupTotalColumns = {
  total: SQL<number>;
  inCatalog: SQL<number>;
  seen: SQL<number>;
};

function groupTotalColumns(): Record<CreditGroup, GroupTotalColumns> {
  return Object.fromEntries(
    CREDIT_GROUP_VALUES.map((group) => {
      const inGroup = sql`${group} = any(${schema.personCredits.creditGroups})`;
      return [
        group,
        {
          total: sql<number>`count(*) filter (where ${inGroup})::int`,
          inCatalog: sql<number>`count(${schema.mediaItems.id}) filter (where ${inGroup})::int`,
          seen: sql<number>`count(*) filter (where ${inGroup} and ${seenStateOf(schema.personCredits)})::int`,
        },
      ];
    }),
  ) as Record<CreditGroup, GroupTotalColumns>;
}

function toGroupTotals(
  row: Record<CreditGroup, { total: number; inCatalog: number; seen: number }>,
): GroupTotals[] {
  return CREDIT_GROUP_VALUES.flatMap((group) =>
    row[group].total > 0
      ? [{ group, seen: row[group].seen, total: row[group].total, inCatalog: row[group].inCatalog }]
      : [],
  );
}

@Injectable()
export class DrizzlePersonLibraryRepository implements IPersonLibraryRepository {
  private readonly logger = new Logger(DrizzlePersonLibraryRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findCredits(userId: string, personId: string): Promise<PersonLibraryCredit[]> {
    return withDbError(
      'find person credits with library',
      this.logger,
      async () => {
        const rows: PersonLibraryCreditRow[] = await this.db
          .select({
            mediaType: schema.personCredits.mediaType,
            titleTmdbId: schema.personCredits.titleTmdbId,
            creditGroups: schema.personCredits.creditGroups,
            knownForRank: schema.personCredits.knownForRank,
            popularity: schema.personCredits.popularity,
            mediaItemId: schema.mediaItems.id,
            mediaTitle: schema.mediaItems.title,
            mediaSlug: schema.mediaItems.slug,
            mediaPosterPath: schema.mediaItems.posterPath,
            mediaReleaseDate: schema.mediaItems.releaseDate,
            isEligible: sql<boolean>`${notIneligibleCatalogTitle(this.db)}`,
            state: schema.userMediaState.state,
          })
          .from(schema.personCredits)
          .leftJoin(schema.mediaItems, readyCatalogTitleOfCredit(schema.personCredits))
          .leftJoin(
            schema.userMediaState,
            and(
              eq(schema.userMediaState.mediaItemId, schema.mediaItems.id),
              eq(schema.userMediaState.userId, userId),
            ),
          )
          .where(eq(schema.personCredits.personId, personId))
          .orderBy(asc(schema.personCredits.id));
        return rows.map(toLibraryCredit);
      },
      { userId, personId },
    );
  }

  async findTotals(
    userId: string,
    personTmdbIds: number[],
  ): Promise<Map<number, PersonLibraryTotals>> {
    if (personTmdbIds.length === 0) {
      return new Map();
    }
    return withDbError(
      'summarize person library totals',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            tmdbId: schema.people.tmdbId,
            total: sql<number>`count(*)::int`,
            inCatalog: sql<number>`count(${schema.mediaItems.id})::int`,
            seen: sql<number>`count(*) filter (where ${seenStateOf(schema.personCredits)})::int`,
          })
          .from(schema.people)
          .innerJoin(schema.personCredits, eq(schema.personCredits.personId, schema.people.id))
          .leftJoin(schema.mediaItems, readyCatalogTitleOfCredit(schema.personCredits))
          .leftJoin(
            schema.userMediaState,
            and(
              eq(schema.userMediaState.mediaItemId, schema.mediaItems.id),
              eq(schema.userMediaState.userId, userId),
            ),
          )
          .where(inArray(schema.people.tmdbId, personTmdbIds))
          .groupBy(schema.people.tmdbId);
        return new Map(
          rows.map((row) => [
            row.tmdbId,
            { seen: row.seen, total: row.total, inCatalog: row.inCatalog },
          ]),
        );
      },
      { userId },
    );
  }

  async findGroupTotals(
    userId: string,
    personTmdbIds: number[],
  ): Promise<Map<number, GroupTotals[]>> {
    if (personTmdbIds.length === 0) {
      return new Map();
    }
    return withDbError(
      'summarize person library totals per group',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ tmdbId: schema.people.tmdbId, ...groupTotalColumns() })
          .from(schema.people)
          .innerJoin(schema.personCredits, eq(schema.personCredits.personId, schema.people.id))
          .leftJoin(schema.mediaItems, readyCatalogTitleOfCredit(schema.personCredits))
          .leftJoin(
            schema.userMediaState,
            and(
              eq(schema.userMediaState.mediaItemId, schema.mediaItems.id),
              eq(schema.userMediaState.userId, userId),
            ),
          )
          .where(inArray(schema.people.tmdbId, personTmdbIds))
          .groupBy(schema.people.tmdbId);
        return new Map(rows.map((row) => [row.tmdbId, toGroupTotals(row)]));
      },
      { userId },
    );
  }

  async findUpcomingCandidates(
    userId: string,
    today: string,
    personTmdbIds: number[] | null,
  ): Promise<UpcomingCreditCandidate[]> {
    if (personTmdbIds !== null && personTmdbIds.length === 0) {
      return [];
    }
    return withDbError(
      'find upcoming credits of followed people',
      this.logger,
      async () => {
        const rows: UpcomingCandidateRow[] = await this.db
          .select({
            personTmdbId: schema.people.tmdbId,
            personName: schema.people.name,
            personProfilePath: schema.people.profilePath,
            notifyGroups: schema.userPersonFollows.notifyGroups,
            mediaType: schema.personCredits.mediaType,
            titleTmdbId: schema.personCredits.titleTmdbId,
            creditGroups: schema.personCredits.creditGroups,
            character: schema.personCredits.character,
            title: schema.personCredits.title,
            posterPath: schema.personCredits.posterPath,
            releaseDate: schema.personCredits.releaseDate,
            popularity: schema.personCredits.popularity,
            mediaItemId: schema.mediaItems.id,
            mediaSlug: schema.mediaItems.slug,
          })
          .from(schema.userPersonFollows)
          .innerJoin(schema.people, eq(schema.people.id, schema.userPersonFollows.personId))
          .innerJoin(schema.personCredits, eq(schema.personCredits.personId, schema.people.id))
          .leftJoin(schema.mediaItems, readyCatalogTitleOfCredit(schema.personCredits))
          .leftJoin(schema.movies, eq(schema.movies.mediaItemId, schema.mediaItems.id))
          .leftJoin(schema.shows, eq(schema.shows.mediaItemId, schema.mediaItems.id))
          .where(
            and(
              eq(schema.userPersonFollows.userId, userId),
              eq(schema.people.isAdult, false),
              upcomingCreditCondition(today),
              matchesFollowedRoles(
                schema.personCredits.creditGroups,
                schema.userPersonFollows.notifyGroups,
              ),
              personTmdbIds === null ? undefined : inArray(schema.people.tmdbId, personTmdbIds),
            ),
          )
          .orderBy(
            sql`${schema.personCredits.releaseDate} asc nulls last`,
            asc(schema.personCredits.id),
          )
          .limit(UPCOMING_CANDIDATE_LIMIT);
        return rows.map(toUpcomingCandidate);
      },
      { userId },
    );
  }
}
