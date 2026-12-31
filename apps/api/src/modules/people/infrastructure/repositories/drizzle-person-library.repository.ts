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
  type PersonLibraryCredit,
  type PersonLibrarySummary,
} from '@/modules/people/domain/entities/person-library';
import { type UpcomingCreditCandidate } from '@/modules/people/domain/entities/person-upcoming';
import { type IPersonLibraryRepository } from '@/modules/people/domain/repositories/person-library.repository.interface';

import {
  toLibraryCredit,
  toUpcomingCandidate,
  type PersonLibraryCreditRow,
  type UpcomingCandidateRow,
} from '../mappers/person-library.mapper';
import { libraryState, seenStateOf } from '../queries/library-catalog.conditions';
import { notIneligibleCatalogTitle } from '../queries/shared/catalog-eligibility.condition';
import { readyCatalogTitleOfCredit } from '../queries/shared/catalog-title.conditions';
import {
  countableCreditIn,
  countableCreditInAnyGroup,
} from '../queries/shared/countable-credit.condition';
import { matchesFollowedRoles } from '../queries/shared/followed-roles.condition';
import { upcomingCreditCondition } from '../queries/shared/upcoming-credit.condition';

type TotalColumns = {
  total: SQL<number>;
  inCatalog: SQL<number>;
  seen: SQL<number>;
};

type TotalValues = { total: number; inCatalog: number; seen: number };

function totalColumnsWhere(counted: SQL): TotalColumns {
  return {
    total: sql<number>`count(*) filter (where ${counted})::int`,
    inCatalog: sql<number>`count(${schema.mediaItems.id}) filter (where ${counted})::int`,
    seen: sql<number>`count(*) filter (where ${counted} and ${seenStateOf(schema.personCredits)})::int`,
  };
}

function allCreditTotalColumns(today: string): {
  allTotal: SQL<number>;
  allInCatalog: SQL<number>;
  allSeen: SQL<number>;
} {
  const { total, inCatalog, seen } = totalColumnsWhere(countableCreditInAnyGroup(today));
  return { allTotal: total, allInCatalog: inCatalog, allSeen: seen };
}

function groupTotalColumns(today: string): Record<CreditGroup, TotalColumns> {
  return Object.fromEntries(
    CREDIT_GROUP_VALUES.map((group) => [group, totalColumnsWhere(countableCreditIn(group, today))]),
  ) as Record<CreditGroup, TotalColumns>;
}

function toSummary(
  row: Record<CreditGroup, TotalValues> & {
    allTotal: number;
    allInCatalog: number;
    allSeen: number;
  },
): PersonLibrarySummary {
  return {
    totals: { seen: row.allSeen, total: row.allTotal, inCatalog: row.allInCatalog },
    groups: CREDIT_GROUP_VALUES.flatMap((group) =>
      row[group].total > 0
        ? [
            {
              group,
              seen: row[group].seen,
              total: row[group].total,
              inCatalog: row[group].inCatalog,
            },
          ]
        : [],
    ),
  };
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
            releaseDate: schema.personCredits.releaseDate,
            episodeCount: schema.personCredits.episodeCount,
            character: schema.personCredits.character,
            billingOrder: schema.personCredits.billingOrder,
            voteCount: schema.personCredits.voteCount,
            voteAverage: schema.personCredits.voteAverage,
            knownForRank: schema.personCredits.knownForRank,
            mediaItemId: schema.mediaItems.id,
            mediaTitle: schema.mediaItems.title,
            mediaSlug: schema.mediaItems.slug,
            mediaPosterPath: schema.mediaItems.posterPath,
            mediaReleaseDate: schema.mediaItems.releaseDate,
            isEligible: sql<boolean>`${notIneligibleCatalogTitle(this.db)}`,
            state: libraryState,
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
          .orderBy(asc(schema.personCredits.mediaType), asc(schema.personCredits.titleTmdbId));
        return rows.map(toLibraryCredit);
      },
      { userId, personId },
    );
  }

  async findSummaries(
    userId: string,
    personTmdbIds: number[],
    today: string,
  ): Promise<Map<number, PersonLibrarySummary>> {
    if (personTmdbIds.length === 0) {
      return new Map();
    }
    return withDbError(
      'summarize person library',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            tmdbId: schema.people.tmdbId,
            ...allCreditTotalColumns(today),
            ...groupTotalColumns(today),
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
        return new Map(rows.map((row) => [row.tmdbId, toSummary(row)]));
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
            posterPath: sql<
              string | null
            >`coalesce(${schema.mediaItems.posterPath}, ${schema.personCredits.posterPath})`,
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
