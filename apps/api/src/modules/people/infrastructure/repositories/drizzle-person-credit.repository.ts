import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions/app.exception';
import { chunksOf } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { ENTITY_DOC_KIND } from '@/modules/entity-docs/public';
import { PERSON_DOCUMENT_SCHEMA_VERSION } from '@/modules/people/domain/constants/person-document.constants';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import { type PersonDocumentSource } from '@/modules/people/domain/entities/person-document';
import { type PersonCreditDiff } from '@/modules/people/domain/policies/person-credit-diff.policy';
import {
  type CreditDiffApplication,
  type FollowBaseline,
  type IPersonCreditRepository,
  type UnfollowedCreditsEviction,
} from '@/modules/people/domain/repositories/person-credit.repository.interface';
import { type PersonCreditKey } from '@/modules/people/domain/utils/person-credit-key';

import { toPerson, toPersonCredit, toPersonCreditValues } from '../mappers/person-row.mapper';
import { insertWorkEvents } from '../queries/work-event-insert';

const CREDIT_WRITE_CHUNK_SIZE = 200;

const { people, personCredits } = schema;

type Transaction = Parameters<Parameters<PostgresJsDatabase<typeof schema>['transaction']>[0]>[0];

const creditOfPerson = (personId: string, key: PersonCreditKey) =>
  and(
    eq(personCredits.personId, personId),
    eq(personCredits.mediaType, key.mediaType),
    eq(personCredits.titleTmdbId, key.titleTmdbId),
  );

@Injectable()
export class DrizzlePersonCreditRepository implements IPersonCreditRepository {
  private readonly logger = new Logger(DrizzlePersonCreditRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findByPerson(personId: string): Promise<PersonCredit[]> {
    const rows = await withDbError(
      'find person credits',
      this.logger,
      () =>
        this.db
          .select()
          .from(personCredits)
          .where(eq(personCredits.personId, personId))
          .orderBy(asc(personCredits.mediaType), asc(personCredits.titleTmdbId)),
      { personId },
    );
    return rows.map(toPersonCredit);
  }

  async applyDiff(
    personId: string,
    diff: PersonCreditDiff,
    application: CreditDiffApplication,
  ): Promise<void> {
    await withDbError(
      'apply person credit diff',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await this.claimCreditsSync(tx, personId, application);
          await this.deleteCredits(tx, personId, diff.deletes);
          await this.insertCredits(tx, personId, diff.inserts, application.isBaseline);
          await this.updateCredits(tx, personId, diff.updates);
          await insertWorkEvents(tx, application.workEvents);
        }),
      {
        personId,
        inserts: diff.inserts.length,
        updates: diff.updates.length,
        deletes: diff.deletes.length,
        workEvents: application.workEvents.length,
      },
    );
  }

  async evictUnfollowed({ syncedBefore, limit }: UnfollowedCreditsEviction): Promise<number> {
    const rows = await withDbError('evict credits of unfollowed people', this.logger, () =>
      this.db.execute<{ id: string }>(sql`
        WITH stale AS (
          UPDATE ${people}
          SET credits_synced_at = NULL, baseline_at = NULL, updated_at = now()
          WHERE id IN (
            SELECT p.id FROM ${people} AS p
            WHERE p.credits_synced_at < ${syncedBefore.toISOString()}::timestamp
              AND NOT EXISTS (
                SELECT 1 FROM ${schema.userPersonFollows} AS f WHERE f.person_id = p.id
              )
            ORDER BY p.id
            LIMIT ${limit}
            FOR UPDATE SKIP LOCKED
          )
          RETURNING id
        ), evicted AS (
          DELETE FROM ${personCredits}
          WHERE person_id IN (SELECT id FROM stale)
        )
        SELECT id FROM stale
      `),
    );
    return rows.length;
  }

  async dropRowsOfUnfollowedWithDocuments(limit: number): Promise<number> {
    const rows = await withDbError(
      'drop rows of unfollowed people with documents',
      this.logger,
      () =>
        this.db.execute<{ id: string }>(sql`
        WITH covered AS (
          UPDATE ${people}
          SET baseline_at = NULL, updated_at = now()
          WHERE id IN (
            SELECT p.id FROM ${people} AS p
            WHERE EXISTS (SELECT 1 FROM ${personCredits} AS c WHERE c.person_id = p.id)
              AND NOT EXISTS (
                SELECT 1 FROM ${schema.userPersonFollows} AS f WHERE f.person_id = p.id
              )
              AND EXISTS (
                SELECT 1 FROM ${schema.entityDocs} AS d
                WHERE d.kind = ${ENTITY_DOC_KIND.PERSON} AND d.tmdb_id = p.tmdb_id
                  AND d.schema_version = ${PERSON_DOCUMENT_SCHEMA_VERSION}
              )
            ORDER BY p.id
            LIMIT ${limit}
            FOR UPDATE SKIP LOCKED
          )
          RETURNING id
        ), dropped AS (
          DELETE FROM ${personCredits}
          WHERE person_id IN (SELECT id FROM covered)
        )
        SELECT id FROM covered
      `),
    );
    return rows.length;
  }

  async replaceWithBaseline(personId: string, baseline: FollowBaseline): Promise<void> {
    await withDbError(
      'replace person credits with a follow baseline',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await tx
            .select({ id: people.id })
            .from(people)
            .where(eq(people.id, personId))
            .for('update');
          await tx.delete(personCredits).where(eq(personCredits.personId, personId));
          for (const chunk of chunksOf(baseline.credits, CREDIT_WRITE_CHUNK_SIZE)) {
            await tx
              .insert(personCredits)
              .values(
                chunk.map((credit) => ({
                  ...toPersonCreditValues(personId, { ...credit, isBaseline: true }),
                  firstSeenAt: baseline.baselineAt,
                })),
              )
              .onConflictDoNothing({
                target: [
                  personCredits.personId,
                  personCredits.mediaType,
                  personCredits.titleTmdbId,
                ],
              });
          }
          await tx
            .update(people)
            .set({
              baselineAt: baseline.baselineAt,
              creditsSyncedAt: sql`coalesce(${people.creditsSyncedAt}, ${baseline.fetchedAt.toISOString()}::timestamp)`,
              updatedAt: baseline.baselineAt,
            })
            .where(eq(people.id, personId));
        }),
      { personId, credits: baseline.credits.length },
    );
  }

  async resetBaseline(personId: string): Promise<void> {
    await withDbError(
      'reset person follow baseline',
      this.logger,
      () => this.db.update(people).set({ baselineAt: null }).where(eq(people.id, personId)),
      { personId },
    );
  }

  async findDocumentSources(
    afterPersonId: string | null,
    limit: number,
  ): Promise<PersonDocumentSource[]> {
    return withDbError(
      'find people to build documents for',
      this.logger,
      async () => {
        const syncedPeople = await this.db
          .select()
          .from(people)
          .where(
            and(
              isNotNull(people.creditsSyncedAt),
              afterPersonId === null ? undefined : gt(people.id, afterPersonId),
              sql`EXISTS (SELECT 1 FROM ${personCredits} WHERE ${personCredits.personId} = ${people.id})`,
            ),
          )
          .orderBy(asc(people.id))
          .limit(limit);
        if (syncedPeople.length === 0) {
          return [];
        }
        const rows = await this.db
          .select()
          .from(personCredits)
          .where(
            inArray(
              personCredits.personId,
              syncedPeople.map(({ id }) => id),
            ),
          );
        const creditsByPerson = new Map<string, PersonCredit[]>();
        for (const row of rows) {
          const credits = creditsByPerson.get(row.personId) ?? [];
          credits.push(toPersonCredit(row));
          creditsByPerson.set(row.personId, credits);
        }
        return syncedPeople.flatMap((row) =>
          row.creditsSyncedAt === null
            ? []
            : [
                {
                  person: toPerson(row),
                  credits: creditsByPerson.get(row.id) ?? [],
                  creditsSyncedAt: row.creditsSyncedAt,
                },
              ],
        );
      },
      { afterPersonId, limit },
    );
  }

  private async claimCreditsSync(
    tx: Transaction,
    personId: string,
    { syncedAt, isBaseline, previousCreditsSyncedAt }: CreditDiffApplication,
  ): Promise<void> {
    const claimed = await tx
      .update(people)
      .set({
        creditsSyncedAt: syncedAt,
        ...(isBaseline ? { baselineAt: syncedAt } : {}),
        updatedAt: syncedAt,
      })
      .where(
        and(
          eq(people.id, personId),
          previousCreditsSyncedAt === null
            ? isNull(people.creditsSyncedAt)
            : eq(people.creditsSyncedAt, previousCreditsSyncedAt),
        ),
      )
      .returning({ id: people.id });
    if (claimed.length === 0) {
      throw new AppException(
        ErrorCode.RESOURCE_CONFLICT,
        'Person credits changed while the sync was running',
        HttpStatus.CONFLICT,
        { personId },
      );
    }
  }

  private async deleteCredits(
    tx: Transaction,
    personId: string,
    keys: readonly PersonCreditKey[],
  ): Promise<void> {
    for (const chunk of chunksOf(keys, CREDIT_WRITE_CHUNK_SIZE)) {
      await tx
        .delete(personCredits)
        .where(or(...chunk.map((key) => creditOfPerson(personId, key))));
    }
  }

  private async insertCredits(
    tx: Transaction,
    personId: string,
    credits: readonly PersonCredit[],
    isBaseline: boolean,
  ): Promise<void> {
    for (const chunk of chunksOf(credits, CREDIT_WRITE_CHUNK_SIZE)) {
      await tx
        .insert(personCredits)
        .values(
          chunk.map((credit) =>
            toPersonCreditValues(personId, {
              ...credit,
              isBaseline: isBaseline || credit.isBaseline,
            }),
          ),
        )
        .onConflictDoNothing({
          target: [personCredits.personId, personCredits.mediaType, personCredits.titleTmdbId],
        });
    }
  }

  private async updateCredits(
    tx: Transaction,
    personId: string,
    credits: readonly PersonCredit[],
  ): Promise<void> {
    for (const credit of credits) {
      await tx
        .update(personCredits)
        .set(toPersonCreditValues(personId, credit))
        .where(creditOfPerson(personId, credit));
    }
  }
}
