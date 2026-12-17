import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MS_PER_HOUR } from '@/common/constants';
import { chunksOf, firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { errorMessage } from '@/common/utils/error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  ENTITY_DOC_FETCHED_AT_REFRESH_DAYS,
  ENTITY_DOC_KIND_VALUES,
  ENTITY_DOC_MAX_COMPRESSED_BYTES,
  ENTITY_DOC_SEEN_REFRESH_HOURS,
  ENTITY_DOC_WRITE_CHUNK_SIZE,
  ENTITY_DOC_WRITE_OUTCOME,
  type EntityDocKind,
  type EntityDocWriteOutcome,
} from '@/modules/entity-docs/domain/constants/entity-doc.constants';
import {
  type EntityDocKey,
  type EntityDocsEviction,
  type EntityDocsWrite,
  type EntityDocToStore,
  type StoredEntityDoc,
} from '@/modules/entity-docs/domain/entities/entity-doc';
import { type IDocumentStore } from '@/modules/entity-docs/domain/ports/document-store.port';

import { decodeEntityDocBody, encodeEntityDocBody } from './entity-doc-body.codec';

const { entityDocs } = schema;

type EntityDocRow = typeof entityDocs.$inferSelect;
type EntityDocValues = typeof entityDocs.$inferInsert;

interface EvictionRow extends Record<string, unknown> {
  evicted_docs: number;
  evicted_bytes: number;
  remaining_bytes: number;
}

function keyOf(key: EntityDocKey): SQL | undefined {
  return and(eq(entityDocs.kind, key.kind), eq(entityDocs.tmdbId, key.tmdbId));
}

function keysOf(keys: readonly EntityDocKey[]): SQL {
  const rows = JSON.stringify(keys.map(({ kind, tmdbId }) => ({ kind, tmdb_id: tmdbId })));
  return sql`(${entityDocs.kind}, ${entityDocs.tmdbId}) IN (SELECT k.kind, k.tmdb_id FROM jsonb_to_recordset(${rows}::jsonb) AS k(kind text, tmdb_id int))`;
}

function seenBefore(staleBefore: Date): SQL {
  return sql`(${entityDocs.lastSeenAt} IS NULL OR ${entityDocs.lastSeenAt} < ${staleBefore.toISOString()}::timestamp)`;
}

const incomingIsNewer = sql`excluded.fetched_at >= ${entityDocs.fetchedAt}`;

const incomingChangesContent = sql`(${entityDocs.body} IS DISTINCT FROM excluded.body OR ${entityDocs.schemaVersion} <> excluded.schema_version)`;

const storedFetchedAtIsStale = sql`${entityDocs.fetchedAt} < excluded.fetched_at - make_interval(days => ${ENTITY_DOC_FETCHED_AT_REFRESH_DAYS})`;

function evictionStatement(budgetBytes: number): SQL {
  return sql`
    WITH sized AS (
      SELECT kind, tmdb_id, octet_length(body)::bigint AS bytes,
        sum(octet_length(body)::bigint) OVER (
          ORDER BY coalesce(last_seen_at, fetched_at) ASC, kind ASC, tmdb_id ASC
        ) AS running_bytes,
        sum(octet_length(body)::bigint) OVER () AS total_bytes
      FROM ${entityDocs}
    ), doomed AS (
      SELECT kind, tmdb_id, bytes FROM sized
      WHERE running_bytes - bytes < total_bytes - ${budgetBytes}
    ), deleted AS (
      DELETE FROM ${entityDocs} AS d
      USING doomed
      WHERE d.kind = doomed.kind AND d.tmdb_id = doomed.tmdb_id
      RETURNING doomed.bytes
    )
    SELECT
      (SELECT count(*) FROM deleted)::int AS evicted_docs,
      coalesce((SELECT sum(bytes) FROM deleted), 0)::bigint AS evicted_bytes,
      coalesce((SELECT max(total_bytes) FROM sized), 0)::bigint
        - coalesce((SELECT sum(bytes) FROM deleted), 0)::bigint AS remaining_bytes
  `;
}

function isEntityDocKind(value: string): value is EntityDocKind {
  return ENTITY_DOC_KIND_VALUES.includes(value);
}

function newestPerKey(docs: readonly EntityDocToStore[]): EntityDocToStore[] {
  const byKey = new Map<string, EntityDocToStore>();
  for (const doc of docs) {
    const id = `${doc.key.kind}:${doc.key.tmdbId}`;
    const kept = byKey.get(id);
    if (kept === undefined || kept.fetchedAt <= doc.fetchedAt) {
      byKey.set(id, doc);
    }
  }
  return [...byKey.values()];
}

@Injectable()
export class PostgresDocumentStore implements IDocumentStore {
  private readonly logger = new Logger(PostgresDocumentStore.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async get(key: EntityDocKey): Promise<StoredEntityDoc | null> {
    const row = firstOrUndefined(
      await withDbError(
        'get entity doc',
        this.logger,
        () => this.db.select().from(entityDocs).where(keyOf(key)).limit(1),
        { ...key },
      ),
    );
    return row === undefined ? null : (firstOrUndefined(await this.toStoredDocs([row])) ?? null);
  }

  async getMany(keys: readonly EntityDocKey[]): Promise<StoredEntityDoc[]> {
    if (keys.length === 0) {
      return [];
    }
    const rows = await withDbError(
      'get entity docs',
      this.logger,
      () => this.db.select().from(entityDocs).where(keysOf(keys)),
      { count: keys.length },
    );
    return this.toStoredDocs(rows);
  }

  async put(doc: EntityDocToStore): Promise<EntityDocWriteOutcome> {
    const { written, tooLarge } = await this.putMany([doc]);
    if (tooLarge.length > 0) {
      return ENTITY_DOC_WRITE_OUTCOME.TOO_LARGE;
    }
    return written > 0 ? ENTITY_DOC_WRITE_OUTCOME.WRITTEN : ENTITY_DOC_WRITE_OUTCOME.NOT_CHANGED;
  }

  putMany(docs: readonly EntityDocToStore[]): Promise<EntityDocsWrite> {
    return this.write(docs, (chunk) => this.upsert(chunk));
  }

  insertMissing(docs: readonly EntityDocToStore[]): Promise<EntityDocsWrite> {
    return this.write(docs, (chunk) => this.insertIfAbsent(chunk));
  }

  async delete(key: EntityDocKey): Promise<void> {
    await withDbError(
      'delete entity doc',
      this.logger,
      () => this.db.delete(entityDocs).where(keyOf(key)),
      { ...key },
    );
  }

  async markSeen(keys: readonly EntityDocKey[], seenAt: Date): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    const staleBefore = new Date(seenAt.getTime() - ENTITY_DOC_SEEN_REFRESH_HOURS * MS_PER_HOUR);
    await withDbError(
      'mark entity docs seen',
      this.logger,
      () =>
        this.db
          .update(entityDocs)
          .set({ lastSeenAt: seenAt })
          .where(and(keysOf(keys), seenBefore(staleBefore))),
      { count: keys.length },
    );
  }

  async evictToBudget(budgetBytes: number): Promise<EntityDocsEviction> {
    const totalBytes = await this.totalBytes();
    if (totalBytes <= budgetBytes) {
      return { evictedDocs: 0, evictedBytes: 0, remainingBytes: totalBytes };
    }
    const rows = await withDbError('evict entity docs to budget', this.logger, () =>
      this.db.execute<EvictionRow>(evictionStatement(budgetBytes)),
    );
    const row = firstOrUndefined(rows);
    return {
      evictedDocs: Number(row?.evicted_docs ?? 0),
      evictedBytes: Number(row?.evicted_bytes ?? 0),
      remainingBytes: Number(row?.remaining_bytes ?? 0),
    };
  }

  private async write(
    docs: readonly EntityDocToStore[],
    writeChunk: (chunk: readonly EntityDocValues[]) => Promise<number>,
  ): Promise<EntityDocsWrite> {
    const encoded = await Promise.all(
      newestPerKey(docs).map(async (doc) => ({ doc, body: await encodeEntityDocBody(doc.body) })),
    );
    const tooLarge = encoded.filter(({ body }) => body.length > ENTITY_DOC_MAX_COMPRESSED_BYTES);
    const values = encoded
      .filter(({ body }) => body.length <= ENTITY_DOC_MAX_COMPRESSED_BYTES)
      .map(({ doc, body }) => this.valuesOf(doc, body));
    let written = 0;
    for (const chunk of chunksOf(values, ENTITY_DOC_WRITE_CHUNK_SIZE)) {
      written += await writeChunk(chunk);
    }
    return { written, tooLarge: tooLarge.map(({ doc }) => doc.key) };
  }

  private async insertIfAbsent(values: readonly EntityDocValues[]): Promise<number> {
    const written = await withDbError(
      'insert missing entity docs',
      this.logger,
      () =>
        this.db
          .insert(entityDocs)
          .values([...values])
          .onConflictDoNothing({ target: [entityDocs.kind, entityDocs.tmdbId] })
          .returning({ tmdbId: entityDocs.tmdbId }),
      { count: values.length },
    );
    return written.length;
  }

  private async totalBytes(): Promise<number> {
    const rows = await withDbError('measure entity docs', this.logger, () =>
      this.db.execute<{ total_bytes: number }>(
        sql`SELECT coalesce(sum(octet_length(body)), 0)::bigint AS total_bytes FROM ${entityDocs}`,
      ),
    );
    return Number(firstOrUndefined(rows)?.total_bytes ?? 0);
  }

  private valuesOf(doc: EntityDocToStore, body: Buffer): EntityDocValues {
    return {
      kind: doc.key.kind,
      tmdbId: doc.key.tmdbId,
      schemaVersion: doc.schemaVersion,
      body,
      fetchedAt: doc.fetchedAt,
    };
  }

  private async upsert(values: readonly EntityDocValues[]): Promise<number> {
    const written = await withDbError(
      'put entity docs',
      this.logger,
      () =>
        this.db
          .insert(entityDocs)
          .values([...values])
          .onConflictDoUpdate({
            target: [entityDocs.kind, entityDocs.tmdbId],
            set: {
              schemaVersion: sql`excluded.schema_version`,
              body: sql`excluded.body`,
              fetchedAt: sql`excluded.fetched_at`,
            },
            setWhere: sql`${incomingIsNewer} AND (${incomingChangesContent} OR ${storedFetchedAtIsStale})`,
          })
          .returning({ tmdbId: entityDocs.tmdbId }),
      { count: values.length },
    );
    return written.length;
  }

  private async toStoredDocs(rows: readonly EntityDocRow[]): Promise<StoredEntityDoc[]> {
    const docs: StoredEntityDoc[] = [];
    let unreadable = 0;
    let lastReason: string | null = null;
    for (const row of rows) {
      if (!isEntityDocKind(row.kind)) {
        unreadable += 1;
        lastReason = `unknown kind ${row.kind}`;
        continue;
      }
      try {
        docs.push({
          key: { kind: row.kind, tmdbId: row.tmdbId },
          schemaVersion: row.schemaVersion,
          body: await decodeEntityDocBody(row.body),
          fetchedAt: row.fetchedAt,
          lastSeenAt: row.lastSeenAt,
        });
      } catch (error) {
        unreadable += 1;
        lastReason = errorMessage(error);
      }
    }
    if (unreadable > 0) {
      this.logger.warn({ message: 'entity_docs.unreadable', unreadable, reason: lastReason });
    }
    return docs;
  }
}
