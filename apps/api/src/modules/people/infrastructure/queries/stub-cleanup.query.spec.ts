import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { StubCleanupQuery } from './stub-cleanup.query';

const NOW = new Date('2026-12-17T00:00:00Z');

function transactionalDatabase(rowsPerQuery: unknown[][]) {
  const recording = recordingDatabase(rowsPerQuery as never);
  const db = Object.assign(recording.db, {
    transaction: (run: (tx: typeof recording.db) => unknown) => run(recording.db),
  });
  return { db, queries: recording.queries };
}

describe('StubCleanupQuery', () => {
  it('locks the unreferenced stubs of one window, then deletes only those readers would describe exactly as the stub does', async () => {
    const { db, queries } = transactionalDatabase([
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      [{ id: 'a' }, { id: 'c' }],
      [{ id: 'c' }],
    ]);

    const batch = await new StubCleanupQuery(db).execute({
      afterPersonId: 'start',
      limit: 3,
      now: NOW,
    });

    expect(batch).toEqual({ scanned: 3, deleted: 1, lastPersonId: 'c' });
    const [scan, lock, remove] = queries.map((query) => query.sql.replace(/\s+/g, ' '));
    expect(scan).toContain('ORDER BY p.id LIMIT $');
    expect(lock).toContain('FOR UPDATE SKIP LOCKED');
    for (const condition of [
      'p.details_synced_at IS NULL',
      'p.tmdb_gone_at IS NULL',
      'p.sync_fail_count = 0',
      'p.sync_retry_at IS NULL OR p.sync_retry_at <=',
      'FROM "user_person_follows" AS f',
      'FROM "person_credits" AS c',
      'FROM "person_work_events" AS e',
      'FROM "entity_docs" AS d',
    ]) {
      expect(lock).toContain(condition);
      expect(remove).toContain(condition);
    }
    expect(remove).toContain('WHERE credit.person_tmdb_id = p.tmdb_id');
    expect(remove).toContain('identity.name = p.name');
    expect(remove).toContain('identity.profile_path IS NOT DISTINCT FROM p.profile_path');
    expect(queries[2].params).toEqual(expect.arrayContaining(['a', 'c', NOW.toISOString()]));
    expect(queries[2].params).not.toContain('b');
  });

  it('deletes nothing when every candidate is locked by someone else', async () => {
    const { db, queries } = transactionalDatabase([[{ id: 'a' }], []]);

    await expect(
      new StubCleanupQuery(db).execute({ afterPersonId: null, limit: 1, now: NOW }),
    ).resolves.toEqual({ scanned: 1, deleted: 0, lastPersonId: 'a' });
    expect(queries).toHaveLength(2);
  });

  it('stops at an empty window', async () => {
    const { db } = transactionalDatabase([[]]);

    await expect(
      new StubCleanupQuery(db).execute({ afterPersonId: 'z', limit: 1000, now: NOW }),
    ).resolves.toEqual({ scanned: 0, deleted: 0, lastPersonId: null });
  });
});
