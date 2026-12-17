import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import {
  type FollowedPersonRecord,
  type Page,
  type PageRequest,
  type PersonRef,
} from '@/modules/people/domain/entities/followed-person';
import {
  type PersonFollow,
  type PersonFollowSettings,
} from '@/modules/people/domain/entities/person-follow';
import { type IPersonFollowRepository } from '@/modules/people/domain/repositories/person-follow.repository.interface';

function servedFollowsOf(userId: string): SQL {
  return and(eq(schema.userPersonFollows.userId, userId), eq(schema.people.isAdult, false)) as SQL;
}

function keepStoredRoles(userId: string): { userId: string } {
  return { userId };
}

@Injectable()
export class DrizzlePersonFollowRepository implements IPersonFollowRepository {
  private readonly logger = new Logger(DrizzlePersonFollowRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async isFollowed(personId: string): Promise<boolean> {
    return withDbError(
      'check whether a person is followed',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ one: sql<number>`1` })
          .from(schema.userPersonFollows)
          .where(eq(schema.userPersonFollows.personId, personId))
          .limit(1);
        return rows.length > 0;
      },
      { personId },
    );
  }

  async findPersonRef(tmdbId: number): Promise<PersonRef | null> {
    return withDbError(
      'find person for follow',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            personId: schema.people.id,
            tmdbId: schema.people.tmdbId,
            knownForDepartment: schema.people.knownForDepartment,
            baselineAt: schema.people.baselineAt,
          })
          .from(schema.people)
          .where(and(eq(schema.people.tmdbId, tmdbId), eq(schema.people.isAdult, false)))
          .limit(1);
        return firstOrUndefined(rows) ?? null;
      },
      { tmdbId },
    );
  }

  async upsert(
    userId: string,
    personId: string,
    notifyGroups?: CreditGroup[] | null,
  ): Promise<PersonFollow> {
    return withDbError(
      'upsert person follow',
      this.logger,
      async () => {
        const [row] = await this.db
          .insert(schema.userPersonFollows)
          .values({ userId, personId, notifyGroups: notifyGroups ?? null })
          .onConflictDoUpdate({
            target: [schema.userPersonFollows.userId, schema.userPersonFollows.personId],
            set: notifyGroups === undefined ? keepStoredRoles(userId) : { notifyGroups },
          })
          .returning();
        return {
          userId: row.userId,
          personId: row.personId,
          notifyGroups: row.notifyGroups as CreditGroup[] | null,
          createdAt: row.createdAt,
        };
      },
      { userId, personId },
    );
  }

  async remove(userId: string, personTmdbId: number): Promise<void> {
    await withDbError(
      'remove person follow',
      this.logger,
      async () => {
        await this.db
          .delete(schema.userPersonFollows)
          .where(
            and(
              eq(schema.userPersonFollows.userId, userId),
              inArray(
                schema.userPersonFollows.personId,
                this.db
                  .select({ id: schema.people.id })
                  .from(schema.people)
                  .where(eq(schema.people.tmdbId, personTmdbId)),
              ),
            ),
          );
      },
      { userId, personTmdbId },
    );
  }

  async findPage(userId: string, page: PageRequest): Promise<Page<FollowedPersonRecord>> {
    return withDbError(
      'list followed people',
      this.logger,
      async () => {
        const [rows, countRows] = await Promise.all([
          this.db
            .select({
              personId: schema.people.id,
              tmdbId: schema.people.tmdbId,
              name: schema.people.name,
              profilePath: schema.people.profilePath,
              knownForDepartment: schema.people.knownForDepartment,
              notifyGroups: schema.userPersonFollows.notifyGroups,
              followedAt: schema.userPersonFollows.createdAt,
            })
            .from(schema.userPersonFollows)
            .innerJoin(schema.people, eq(schema.people.id, schema.userPersonFollows.personId))
            .where(servedFollowsOf(userId))
            .orderBy(desc(schema.userPersonFollows.createdAt), desc(schema.userPersonFollows.id))
            .limit(page.limit)
            .offset(page.offset),
          this.db
            .select({ total: sql<number>`count(*)::int` })
            .from(schema.userPersonFollows)
            .innerJoin(schema.people, eq(schema.people.id, schema.userPersonFollows.personId))
            .where(servedFollowsOf(userId)),
        ]);
        return {
          total: firstOrUndefined(countRows)?.total ?? 0,
          items: rows.map((row) => ({
            ...row,
            notifyGroups: row.notifyGroups as CreditGroup[] | null,
          })),
        };
      },
      { userId },
    );
  }

  async findSettings(userId: string, personTmdbId: number): Promise<PersonFollowSettings | null> {
    return withDbError(
      'find person follow settings',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            tmdbId: schema.people.tmdbId,
            notifyGroups: schema.userPersonFollows.notifyGroups,
            followedAt: schema.userPersonFollows.createdAt,
          })
          .from(schema.userPersonFollows)
          .innerJoin(schema.people, eq(schema.people.id, schema.userPersonFollows.personId))
          .where(and(servedFollowsOf(userId), eq(schema.people.tmdbId, personTmdbId)))
          .limit(1);
        const row = firstOrUndefined(rows);
        return row === undefined
          ? null
          : { ...row, notifyGroups: row.notifyGroups as CreditGroup[] | null };
      },
      { userId, personTmdbId },
    );
  }

  async findTmdbIds(userId: string): Promise<number[]> {
    return withDbError(
      'list followed person ids',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ tmdbId: schema.people.tmdbId })
          .from(schema.userPersonFollows)
          .innerJoin(schema.people, eq(schema.people.id, schema.userPersonFollows.personId))
          .where(servedFollowsOf(userId))
          .orderBy(desc(schema.userPersonFollows.createdAt), desc(schema.userPersonFollows.id));
        return rows.map((row) => row.tmdbId);
      },
      { userId },
    );
  }
}
