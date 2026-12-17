import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import {
  ENTITY_DOC_KIND,
  ENTITY_DOC_MAX_COMPRESSED_BYTES,
  ENTITY_DOC_WRITE_OUTCOME,
} from '@/modules/entity-docs/domain/constants/entity-doc.constants';

import { decodeEntityDocBody, encodeEntityDocBody } from './entity-doc-body.codec';
import { PostgresDocumentStore } from './postgres-document-store.adapter';

const dialect = new PgDialect();
const toSql = (fragment: unknown) => dialect.sqlToQuery(fragment as SQL);

const CHAIN_METHODS = [
  'select',
  'from',
  'where',
  'limit',
  'insert',
  'values',
  'onConflictDoUpdate',
  'onConflictDoNothing',
  'update',
  'set',
  'delete',
  'returning',
] as const;

type Chain = Record<(typeof CHAIN_METHODS)[number], jest.Mock>;

function chainResolving(result: unknown): Chain {
  const chain = {} as Chain;
  for (const method of CHAIN_METHODS) {
    chain[method] = jest.fn().mockReturnValue(chain);
  }
  const settled = Promise.resolve(result);
  return Object.assign(chain, { then: settled.then.bind(settled) });
}

const KEY = { kind: ENTITY_DOC_KIND.PERSON, tmdbId: 287 };
const FETCHED_AT = new Date('2026-12-17T10:00:00Z');

function incompressible(bytes: number): string {
  let state = 1;
  let text = '';
  while (text.length < bytes) {
    state = (state * 48271) % 2147483647;
    text += state.toString(36);
  }
  return text;
}

describe('PostgresDocumentStore', () => {
  it('round-trips a body through gzip', async () => {
    const body = { profile: { name: 'Брэд' }, credits: [1, 2, 3] };
    await expect(decodeEntityDocBody(await encodeEntityDocBody(body))).resolves.toEqual(body);
  });

  it('gives the same bytes for the same body, so an unchanged document is not rewritten', async () => {
    const body = { credits: [{ title: 'Fargo' }] };
    expect((await encodeEntityDocBody(body)).equals(await encodeEntityDocBody(body))).toBe(true);
  });

  it('writes only when the document is newer and its body or version changed', async () => {
    const chain = chainResolving([{ tmdbId: 287 }]);
    const store = new PostgresDocumentStore({ insert: chain.insert } as never);

    await expect(
      store.put({ key: KEY, schemaVersion: 1, body: { a: 1 }, fetchedAt: FETCHED_AT }),
    ).resolves.toBe(ENTITY_DOC_WRITE_OUTCOME.WRITTEN);

    const [row] = chain.values.mock.calls[0][0];
    expect(row).toMatchObject({
      kind: 'person',
      tmdbId: 287,
      schemaVersion: 1,
      fetchedAt: FETCHED_AT,
    });
    const guard = toSql(chain.onConflictDoUpdate.mock.calls[0][0].setWhere).sql;
    expect(guard).toContain('excluded.fetched_at >= "entity_docs"."fetched_at"');
    expect(guard).toContain('"entity_docs"."body" IS DISTINCT FROM excluded.body');
    expect(guard).toContain('"entity_docs"."schema_version" <> excluded.schema_version');
    expect(guard).toContain('excluded.fetched_at - make_interval(days =>');
  });

  it('reports a skipped write as not changed', async () => {
    const chain = chainResolving([]);
    const store = new PostgresDocumentStore({ insert: chain.insert } as never);

    await expect(
      store.put({ key: KEY, schemaVersion: 1, body: {}, fetchedAt: FETCHED_AT }),
    ).resolves.toBe(ENTITY_DOC_WRITE_OUTCOME.NOT_CHANGED);
  });

  it('rejects a document over the size guard without touching the database', async () => {
    const chain = chainResolving([]);
    const store = new PostgresDocumentStore({ insert: chain.insert } as never);
    const huge = { text: incompressible(ENTITY_DOC_MAX_COMPRESSED_BYTES * 2) };

    await expect(
      store.put({ key: KEY, schemaVersion: 1, body: huge, fetchedAt: FETCHED_AT }),
    ).resolves.toBe(ENTITY_DOC_WRITE_OUTCOME.TOO_LARGE);
    expect(chain.insert).not.toHaveBeenCalled();
  });

  it('writes the rest of a batch and names the documents that were too large', async () => {
    const chain = chainResolving([{ tmdbId: 1 }]);
    const store = new PostgresDocumentStore({ insert: chain.insert } as never);
    const huge = { text: incompressible(ENTITY_DOC_MAX_COMPRESSED_BYTES * 2) };

    const result = await store.putMany([
      { key: { ...KEY, tmdbId: 1 }, schemaVersion: 1, body: {}, fetchedAt: FETCHED_AT },
      { key: { ...KEY, tmdbId: 2 }, schemaVersion: 1, body: huge, fetchedAt: FETCHED_AT },
    ]);

    expect(result).toEqual({ written: 1, tooLarge: [{ ...KEY, tmdbId: 2 }] });
    expect(chain.values.mock.calls[0][0]).toHaveLength(1);
  });

  it('writes one document per key, the newest one', async () => {
    const chain = chainResolving([{ tmdbId: 287 }]);
    const store = new PostgresDocumentStore({ insert: chain.insert } as never);
    const later = new Date('2026-12-18T10:00:00Z');

    await store.putMany([
      { key: KEY, schemaVersion: 1, body: { v: 'later' }, fetchedAt: later },
      { key: KEY, schemaVersion: 1, body: { v: 'earlier' }, fetchedAt: FETCHED_AT },
    ]);

    const rows = chain.values.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0].fetchedAt).toBe(later);
  });

  it('looks documents up with one parameter, whatever the number of keys', async () => {
    const chain = chainResolving([]);
    const store = new PostgresDocumentStore({ select: chain.select } as never);

    await store.getMany([KEY, { ...KEY, tmdbId: 288 }]);

    const query = toSql(chain.where.mock.calls[0][0]);
    expect(query.sql).toContain('jsonb_to_recordset($1::jsonb) AS k(kind text, tmdb_id int)');
    expect(JSON.parse(query.params[0] as string)).toEqual([
      { kind: 'person', tmdb_id: 287 },
      { kind: 'person', tmdb_id: 288 },
    ]);
  });

  it('evicts the least recently used documents first, by last view or else last fetch', async () => {
    const execute = jest
      .fn()
      .mockResolvedValueOnce([{ total_bytes: '1300' }])
      .mockResolvedValueOnce([{ evicted_docs: 2, evicted_bytes: '300', remaining_bytes: '1000' }]);
    const store = new PostgresDocumentStore({ execute } as never);

    await expect(store.evictToBudget(1000)).resolves.toEqual({
      evictedDocs: 2,
      evictedBytes: 300,
      remainingBytes: 1000,
    });
    const query = toSql(execute.mock.calls[1][0]);
    expect(query.sql).toContain('ORDER BY coalesce(last_seen_at, fetched_at) ASC');
    expect(query.params).toContain(1000);
  });

  it('only measures the table when it is within the budget', async () => {
    const execute = jest.fn().mockResolvedValueOnce([{ total_bytes: '900' }]);
    const store = new PostgresDocumentStore({ execute } as never);

    await expect(store.evictToBudget(1000)).resolves.toEqual({
      evictedDocs: 0,
      evictedBytes: 0,
      remainingBytes: 900,
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('decodes a stored document and treats an unreadable body or unknown kind as a miss', async () => {
    const good = chainResolving([
      {
        kind: 'person',
        tmdbId: 287,
        schemaVersion: 1,
        body: await encodeEntityDocBody({ a: 1 }),
        fetchedAt: FETCHED_AT,
        lastSeenAt: null,
      },
    ]);
    await expect(
      new PostgresDocumentStore({ select: good.select } as never).get(KEY),
    ).resolves.toEqual({
      key: KEY,
      schemaVersion: 1,
      body: { a: 1 },
      fetchedAt: FETCHED_AT,
      lastSeenAt: null,
    });

    const broken = chainResolving([
      {
        kind: 'person',
        tmdbId: 287,
        schemaVersion: 1,
        body: Buffer.from('not gzip'),
        fetchedAt: FETCHED_AT,
        lastSeenAt: null,
      },
    ]);
    await expect(
      new PostgresDocumentStore({ select: broken.select } as never).get(KEY),
    ).resolves.toBeNull();

    const unknownKind = chainResolving([
      {
        kind: 'book',
        tmdbId: 287,
        schemaVersion: 1,
        body: await encodeEntityDocBody({ a: 1 }),
        fetchedAt: FETCHED_AT,
        lastSeenAt: null,
      },
    ]);
    await expect(
      new PostgresDocumentStore({ select: unknownKind.select } as never).getMany([KEY]),
    ).resolves.toEqual([]);
  });

  it('marks documents seen at most once a day', async () => {
    const chain = chainResolving([]);
    const store = new PostgresDocumentStore({ update: chain.update } as never);

    await store.markSeen([KEY], FETCHED_AT);

    expect(chain.set).toHaveBeenCalledWith({ lastSeenAt: FETCHED_AT });
    const query = toSql(chain.where.mock.calls[0][0]);
    expect(query.sql).toContain(
      '"entity_docs"."last_seen_at" IS NULL OR "entity_docs"."last_seen_at" <',
    );
    expect(query.params).toContain('2026-12-16T10:00:00.000Z');
  });

  it('skips the database for empty key lists', async () => {
    const chain = chainResolving([]);
    const store = new PostgresDocumentStore({
      select: chain.select,
      update: chain.update,
      insert: chain.insert,
    } as never);

    await expect(store.getMany([])).resolves.toEqual([]);
    await store.markSeen([], FETCHED_AT);
    await expect(store.putMany([])).resolves.toEqual({ written: 0, tooLarge: [] });
    expect(chain.select).not.toHaveBeenCalled();
    expect(chain.update).not.toHaveBeenCalled();
    expect(chain.insert).not.toHaveBeenCalled();
  });

  it('inserts only documents that do not exist yet, so a backfill never replaces a sync', async () => {
    const chain = chainResolving([{ tmdbId: 1 }]);
    const store = new PostgresDocumentStore({ insert: chain.insert } as never);

    await expect(
      store.insertMissing([
        { key: { ...KEY, tmdbId: 1 }, schemaVersion: 1, body: {}, fetchedAt: FETCHED_AT },
      ]),
    ).resolves.toEqual({ written: 1, tooLarge: [] });
    expect(chain.onConflictDoNothing).toHaveBeenCalled();
    expect(chain.onConflictDoUpdate).not.toHaveBeenCalled();
  });
});
