import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { WORK_EVENT_KIND } from '@/modules/people/domain/constants/work-event-kind';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import { type PersonWorkEvent } from '@/modules/people/domain/entities/person-work-event';
import { drizzleChain } from '@/modules/people/testing/drizzle-chain.testing';

import { DrizzlePersonCreditRepository } from './drizzle-person-credit.repository';

const NOW = utcDateFromDayId('20261209');
const PREVIOUS_SYNC = utcDateFromDayId('20261208');
const dialect = new PgDialect();

const credit: PersonCredit = {
  mediaType: MediaType.MOVIE,
  titleTmdbId: 550,
  creditGroups: ['acting'],
  jobs: [],
  character: 'Tyler Durden',
  title: 'Fight Club',
  originalTitle: 'Fight Club',
  posterPath: null,
  releaseDate: '1999-10-15',
  episodeCount: null,
  billingOrder: 1,
  genreIds: [18],
  voteCount: 30000,
  voteAverage: 8.4,
  popularity: 70,
  knownForRank: 1,
  isBaseline: false,
};

function transactionalDb(claimed: unknown[] = [{ id: 'p-1' }]) {
  const deleteChain = drizzleChain();
  const insertChain = drizzleChain();
  const updateChain = drizzleChain(claimed);
  const tx = {
    delete: deleteChain.delete,
    insert: insertChain.insert,
    update: updateChain.update,
  };
  const db = {
    transaction: jest.fn((work: (transaction: typeof tx) => Promise<void>) => work(tx)),
  };
  return { db, deleteChain, insertChain, updateChain };
}

describe('DrizzlePersonCreditRepository', () => {
  it('maps stored rows and turns missing lists into empty ones', async () => {
    const chain = drizzleChain([
      { ...credit, id: 'c-1', personId: 'p-1', jobs: null, genreIds: null, firstSeenAt: NOW },
    ]);

    const credits = await new DrizzlePersonCreditRepository({
      select: chain.select,
    } as never).findByPerson('p-1');

    expect(credits).toEqual([{ ...credit, genreIds: [] }]);
  });

  it('applies a baseline diff in one transaction and stamps the person', async () => {
    const { db, deleteChain, insertChain, updateChain } = transactionalDb();

    await new DrizzlePersonCreditRepository(db as never).applyDiff(
      'p-1',
      { inserts: [credit], updates: [], deletes: [] },
      { syncedAt: NOW, isBaseline: true, previousCreditsSyncedAt: null, workEvents: [] },
    );

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(dialect.sqlToQuery(updateChain.where.mock.calls[0][0] as SQL).sql).toContain(
      '"credits_synced_at" is null',
    );
    expect(deleteChain.delete).not.toHaveBeenCalled();
    expect(insertChain.values).toHaveBeenCalledWith([
      expect.objectContaining({ personId: 'p-1', titleTmdbId: 550, isBaseline: true }),
    ]);
    expect(insertChain.onConflictDoNothing).toHaveBeenCalled();
    expect(updateChain.set).toHaveBeenCalledWith({
      creditsSyncedAt: NOW,
      baselineAt: NOW,
      updatedAt: NOW,
    });
  });

  it('writes the work events of the new credits in the same transaction, once', async () => {
    const { db, insertChain } = transactionalDb();
    const event: PersonWorkEvent = {
      personId: 'p-1',
      mediaType: MediaType.MOVIE,
      titleTmdbId: 550,
      kind: WORK_EVENT_KIND.ANNOUNCED,
      dedupeKey: '',
      creditGroups: ['acting'],
      jobs: [],
      character: 'Tyler Durden',
      title: 'Fight Club',
      posterPath: null,
      releaseDate: '2027-01-01',
      titleStatus: null,
      occurredAt: NOW,
    };

    await new DrizzlePersonCreditRepository(db as never).applyDiff(
      'p-1',
      { inserts: [credit], updates: [], deletes: [] },
      {
        syncedAt: NOW,
        isBaseline: false,
        previousCreditsSyncedAt: PREVIOUS_SYNC,
        workEvents: [event],
      },
    );

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(insertChain.values).toHaveBeenLastCalledWith([
      expect.objectContaining({
        personId: 'p-1',
        kind: 'announced',
        dedupeKey: '',
        occurredAt: NOW,
      }),
    ]);
    const [eventConflict] = insertChain.onConflictDoNothing.mock.calls.at(-1) as [
      { target: { name: string }[] },
    ];
    expect(eventConflict.target.map((column) => column.name)).toEqual([
      'person_id',
      'media_type',
      'title_tmdb_id',
      'kind',
      'dedupe_key',
    ]);
  });

  it('deletes and updates by title key without touching the baseline marker', async () => {
    const { db, deleteChain, insertChain, updateChain } = transactionalDb();

    await new DrizzlePersonCreditRepository(db as never).applyDiff(
      'p-1',
      {
        inserts: [],
        updates: [{ ...credit, title: 'Fight Club (1999)', isBaseline: true }],
        deletes: [{ mediaType: MediaType.SHOW, titleTmdbId: 1399 }],
      },
      { syncedAt: NOW, isBaseline: false, previousCreditsSyncedAt: PREVIOUS_SYNC, workEvents: [] },
    );

    const deleted = dialect.sqlToQuery(deleteChain.where.mock.calls[0][0] as SQL);
    expect(deleted.params).toEqual(expect.arrayContaining(['p-1', MediaType.SHOW, 1399]));
    expect(insertChain.insert).not.toHaveBeenCalled();
    expect(updateChain.set).toHaveBeenNthCalledWith(1, { creditsSyncedAt: NOW, updatedAt: NOW });
    expect(dialect.sqlToQuery(updateChain.where.mock.calls[0][0] as SQL).params).toContain(
      PREVIOUS_SYNC.toISOString(),
    );
    expect(updateChain.set).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ title: 'Fight Club (1999)', isBaseline: true }),
    );
  });

  it('rolls back with a conflict when the credits changed since the diff was built', async () => {
    const { db, insertChain } = transactionalDb([]);

    await expect(
      new DrizzlePersonCreditRepository(db as never).applyDiff(
        'p-1',
        { inserts: [credit], updates: [], deletes: [] },
        {
          syncedAt: NOW,
          isBaseline: false,
          previousCreditsSyncedAt: PREVIOUS_SYNC,
          workEvents: [],
        },
      ),
    ).rejects.toMatchObject({ code: ErrorCode.RESOURCE_CONFLICT });
    expect(insertChain.insert).not.toHaveBeenCalled();
  });

  it('evicts credits of unfollowed people and resets their sync markers', async () => {
    const execute = jest.fn().mockResolvedValue([{ id: 'p-1' }, { id: 'p-2' }]);

    const evicted = await new DrizzlePersonCreditRepository({ execute } as never).evictUnfollowed({
      syncedBefore: NOW,
      limit: 100,
    });

    expect(evicted).toBe(2);
    const { sql, params } = dialect.sqlToQuery(execute.mock.calls[0][0] as SQL);
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('"user_person_follows"');
    expect(sql).toContain('SET credits_synced_at = NULL, baseline_at = NULL');
    expect(sql).toContain('DELETE FROM "person_credits"');
    expect(sql).not.toContain('person_work_events');
    expect(params).toEqual([NOW.toISOString(), 100]);
  });

  it('wraps a failed transaction in DatabaseException', async () => {
    const db = { transaction: jest.fn().mockRejectedValue(new Error('deadlock')) };

    await expect(
      new DrizzlePersonCreditRepository(db as never).applyDiff(
        'p-1',
        { inserts: [], updates: [], deletes: [] },
        { syncedAt: NOW, isBaseline: false, previousCreditsSyncedAt: null, workEvents: [] },
      ),
    ).rejects.toBeInstanceOf(DatabaseException);
  });
});
