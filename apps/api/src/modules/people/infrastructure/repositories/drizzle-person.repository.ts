import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, count, eq, exists, gt, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { chunksOf, firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { PERSON_SYNC_VERSION } from '@/modules/people/domain/constants/person-sync.constants';
import { type Person, type PersonStub } from '@/modules/people/domain/entities/person';
import {
  type FollowedPeopleDueQuery,
  type IPersonRepository,
  type PersonDetails,
  type StubCleanupBatch,
  type StubCleanupWindow,
} from '@/modules/people/domain/repositories/person.repository.interface';

import { toPerson } from '../mappers/person-row.mapper';
import { StubCleanupQuery } from '../queries/stub-cleanup.query';

const STUB_UPSERT_CHUNK_SIZE = 500;

const { people, userPersonFollows } = schema;

const keepStoredWhenMissing = (column: string) =>
  sql.raw(`COALESCE(excluded.${column}, people.${column})`);

const keepStoredWhenEmpty = (column: string, emptyValue: string) =>
  sql.raw(`COALESCE(NULLIF(excluded.${column}, ${emptyValue}), people.${column})`);

const followBiography = (column: string) =>
  sql.raw(`CASE WHEN excluded.biography IS NULL THEN people.${column} ELSE excluded.${column} END`);

@Injectable()
export class DrizzlePersonRepository implements IPersonRepository {
  private readonly logger = new Logger(DrizzlePersonRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly stubCleanup: StubCleanupQuery,
  ) {}

  async findByTmdbId(tmdbId: number): Promise<Person | null> {
    const rows = await withDbError(
      'find person by tmdb id',
      this.logger,
      () => this.db.select().from(people).where(eq(people.tmdbId, tmdbId)).limit(1),
      { tmdbId },
    );
    const row = firstOrUndefined(rows);
    return row === undefined ? null : toPerson(row);
  }

  async upsertStubs(stubs: PersonStub[]): Promise<void> {
    const ordered = [...stubs].sort((a, b) => a.tmdbId - b.tmdbId);
    for (const chunk of chunksOf(ordered, STUB_UPSERT_CHUNK_SIZE)) {
      await withDbError(
        'upsert person stubs',
        this.logger,
        () =>
          this.db
            .insert(people)
            .values(chunk.map(({ tmdbId, name, profilePath }) => ({ tmdbId, name, profilePath })))
            .onConflictDoUpdate({
              target: people.tmdbId,
              set: {
                name: sql`excluded.name`,
                profilePath: keepStoredWhenMissing('profile_path'),
                updatedAt: sql`now()`,
              },
              setWhere: and(
                isNull(people.detailsSyncedAt),
                sql`(people.name, people.profile_path) IS DISTINCT FROM (excluded.name, COALESCE(excluded.profile_path, people.profile_path))`,
              ),
            }),
        { stubs: chunk.length },
      );
    }
  }

  async saveDetails(details: PersonDetails, syncedAt: Date): Promise<Person> {
    const [row] = await withDbError(
      'save person details',
      this.logger,
      () =>
        this.db
          .insert(people)
          .values({
            ...details,
            detailsSyncedAt: syncedAt,
            tmdbGoneAt: null,
            syncFailCount: 0,
            syncRetryAt: null,
            syncVersion: PERSON_SYNC_VERSION,
            updatedAt: syncedAt,
          })
          .onConflictDoUpdate({
            target: people.tmdbId,
            set: {
              imdbId: keepStoredWhenMissing('imdb_id'),
              name: sql`excluded.name`,
              alsoKnownAs: keepStoredWhenEmpty('also_known_as', `'{}'::text[]`),
              profilePath: keepStoredWhenMissing('profile_path'),
              knownForDepartment: keepStoredWhenMissing('known_for_department'),
              biography: keepStoredWhenMissing('biography'),
              biographyLanguage: followBiography('biography_language'),
              biographySource: followBiography('biography_source'),
              biographySourceUrl: followBiography('biography_source_url'),
              birthday: keepStoredWhenMissing('birthday'),
              deathday: keepStoredWhenMissing('deathday'),
              placeOfBirth: keepStoredWhenMissing('place_of_birth'),
              gender: keepStoredWhenMissing('gender'),
              popularity: keepStoredWhenMissing('popularity'),
              isAdult: sql`excluded.is_adult`,
              externalIds: keepStoredWhenEmpty('external_ids', `'{}'::jsonb`),
              detailsSyncedAt: sql`excluded.details_synced_at`,
              tmdbGoneAt: sql`NULL`,
              syncFailCount: sql`0`,
              syncRetryAt: sql`NULL`,
              syncVersion: sql`excluded.sync_version`,
              updatedAt: sql`excluded.updated_at`,
            },
          })
          .returning(),
      { tmdbId: details.tmdbId },
    );
    return toPerson(row);
  }

  async recordSyncFailure(personId: string, now: Date): Promise<number | null> {
    const rows = await withDbError(
      'record person sync failure',
      this.logger,
      () =>
        this.db
          .update(people)
          .set({ syncFailCount: sql`${people.syncFailCount} + 1`, updatedAt: now })
          .where(
            and(
              eq(people.id, personId),
              or(isNull(people.syncRetryAt), lte(people.syncRetryAt, now)),
            ),
          )
          .returning({ syncFailCount: people.syncFailCount }),
      { personId },
    );
    return firstOrUndefined(rows)?.syncFailCount ?? null;
  }

  async markSyncFailed(personId: string, retryAt: Date): Promise<void> {
    await withDbError(
      'mark person sync failed',
      this.logger,
      () =>
        this.db
          .update(people)
          .set({ syncRetryAt: retryAt, updatedAt: sql`now()` })
          .where(eq(people.id, personId)),
      { personId },
    );
  }

  async markGone(personId: string, at: Date): Promise<void> {
    await withDbError(
      'mark person gone from tmdb',
      this.logger,
      () =>
        this.db
          .update(people)
          .set({ tmdbGoneAt: at, syncFailCount: 0, syncRetryAt: null, updatedAt: at })
          .where(eq(people.id, personId)),
      { personId },
    );
  }

  async findFollowedDueForSync(query: FollowedPeopleDueQuery): Promise<number[]> {
    const rows = await withDbError('find followed people due for sync', this.logger, () =>
      this.db
        .select({ tmdbId: people.tmdbId })
        .from(people)
        .where(
          and(
            this.isFollowed(),
            or(isNull(people.syncRetryAt), lte(people.syncRetryAt, query.now)),
            or(isNull(people.creditsSyncedAt), lt(people.creditsSyncedAt, query.syncedBefore)),
            or(isNull(people.tmdbGoneAt), lt(people.tmdbGoneAt, query.goneCheckedBefore)),
          ),
        )
        .orderBy(sql`${people.creditsSyncedAt} ASC NULLS FIRST`, asc(people.id))
        .limit(query.limit),
    );
    return rows.map(({ tmdbId }) => tmdbId);
  }

  async countFollowedAwaitingRetry(now: Date): Promise<number> {
    const [row] = await withDbError('count followed people awaiting sync retry', this.logger, () =>
      this.db
        .select({ awaiting: count() })
        .from(people)
        .where(and(this.isFollowed(), gt(people.syncRetryAt, now))),
    );
    return row.awaiting;
  }

  private isFollowed() {
    return exists(
      this.db
        .select({ personId: userPersonFollows.personId })
        .from(userPersonFollows)
        .where(eq(userPersonFollows.personId, people.id)),
    );
  }

  deleteStubsCoveredByCredits(window: StubCleanupWindow): Promise<StubCleanupBatch> {
    return this.stubCleanup.execute(window);
  }
}
