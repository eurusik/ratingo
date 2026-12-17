import { Inject, Injectable, Logger } from '@nestjs/common';

import { sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { creditedIdentityOf } from '@/database/credited-identity';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { ENTITY_DOC_KIND } from '@/modules/entity-docs/public';
import {
  type StubCleanupBatch,
  type StubCleanupWindow,
} from '@/modules/people/domain/repositories/person.repository.interface';

const { people } = schema;

function unreferencedStub(now: Date): SQL {
  return sql`
    p.details_synced_at IS NULL
    AND p.tmdb_gone_at IS NULL
    AND p.sync_fail_count = 0
    AND (p.sync_retry_at IS NULL OR p.sync_retry_at <= ${now.toISOString()}::timestamp)
    AND NOT EXISTS (SELECT 1 FROM ${schema.userPersonFollows} AS f WHERE f.person_id = p.id)
    AND NOT EXISTS (SELECT 1 FROM ${schema.personCredits} AS c WHERE c.person_id = p.id)
    AND NOT EXISTS (SELECT 1 FROM ${schema.personWorkEvents} AS e WHERE e.person_id = p.id)
    AND NOT EXISTS (
      SELECT 1 FROM ${schema.entityDocs} AS d
      WHERE d.kind = ${ENTITY_DOC_KIND.PERSON} AND d.tmdb_id = p.tmdb_id
    )`;
}

function idIn(ids: readonly string[]): SQL {
  return sql`p.id IN (${sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  )})`;
}

const describedExactlyAsReadersWould = sql`
  EXISTS (
    SELECT 1 FROM ${creditedIdentityOf(sql`p.tmdb_id`)} AS identity
    WHERE identity.name = p.name
      AND identity.profile_path IS NOT DISTINCT FROM p.profile_path
  )`;

@Injectable()
export class StubCleanupQuery {
  private readonly logger = new Logger(StubCleanupQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  execute({ afterPersonId, limit, now }: StubCleanupWindow): Promise<StubCleanupBatch> {
    return withDbError(
      'delete stub people covered by title credits',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const scanned = await tx.execute<{ id: string }>(sql`
            SELECT p.id FROM ${people} AS p
            WHERE p.details_synced_at IS NULL
              AND (${afterPersonId}::uuid IS NULL OR p.id > ${afterPersonId}::uuid)
            ORDER BY p.id
            LIMIT ${limit}
          `);
          const ids = Array.from(scanned, (row) => row.id);
          if (ids.length === 0) {
            return { scanned: 0, deleted: 0, lastPersonId: null };
          }
          const locked = await tx.execute<{ id: string }>(sql`
            SELECT p.id FROM ${people} AS p
            WHERE ${idIn(ids)} AND ${unreferencedStub(now)}
            FOR UPDATE SKIP LOCKED
          `);
          const lockedIds = Array.from(locked, (row) => row.id);
          const deleted =
            lockedIds.length === 0
              ? []
              : await tx.execute<{ id: string }>(sql`
                  DELETE FROM ${people} AS p
                  WHERE ${idIn(lockedIds)}
                    AND ${unreferencedStub(now)}
                    AND ${describedExactlyAsReadersWould}
                  RETURNING p.id
                `);
          return {
            scanned: ids.length,
            deleted: deleted.length,
            lastPersonId: ids[ids.length - 1],
          };
        }),
      { afterPersonId, limit },
    );
  }
}
