import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { DatabaseException } from '@/common/exceptions/database.exception';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { PERSON_SYNC_VERSION } from '@/modules/people/domain/constants/person-sync.constants';
import { drizzleChain } from '@/modules/people/testing/drizzle-chain.testing';

import { DrizzlePersonRepository } from './drizzle-person.repository';

const NOW = utcDateFromDayId('20261209');
const dialect = new PgDialect();
const toSql = (fragment: unknown) => dialect.sqlToQuery(fragment as SQL);

const personRow = {
  id: 'person-1',
  tmdbId: 287,
  imdbId: null,
  name: 'Brad Pitt',
  alsoKnownAs: null,
  profilePath: null,
  knownForDepartment: null,
  biography: null,
  biographyLanguage: null,
  biographySource: null,
  biographySourceUrl: null,
  birthday: null,
  deathday: null,
  placeOfBirth: null,
  gender: null,
  popularity: null,
  isAdult: false,
  externalIds: null,
  detailsSyncedAt: null,
  creditsSyncedAt: null,
  baselineAt: null,
  tmdbGoneAt: null,
  syncFailCount: 0,
  syncRetryAt: null,
  syncVersion: 0,
  createdAt: NOW,
  updatedAt: NOW,
};

const details = {
  tmdbId: 287,
  imdbId: 'nm0000093',
  name: 'Brad Pitt',
  alsoKnownAs: [],
  profilePath: '/brad.jpg',
  knownForDepartment: 'Acting',
  biography: null,
  biographyLanguage: null,
  biographySource: null,
  biographySourceUrl: null,
  birthday: '1963-12-18',
  deathday: null,
  placeOfBirth: null,
  gender: 2,
  popularity: 20,
  isAdult: false,
  externalIds: {},
};

describe('DrizzlePersonRepository', () => {
  const repositoryWith = (db: Record<string, jest.Mock>) =>
    new DrizzlePersonRepository(db as never, {} as never);

  it('maps a stored person and fills empty lists', async () => {
    const chain = drizzleChain([personRow]);

    const person = await repositoryWith({ select: chain.select }).findByTmdbId(287);

    expect(person).toMatchObject({ id: 'person-1', alsoKnownAs: [], externalIds: {} });
  });

  it('returns null for an unknown person', async () => {
    const chain = drizzleChain([]);

    await expect(repositoryWith({ select: chain.select }).findByTmdbId(1)).resolves.toBeNull();
  });

  it('upserts stubs in TMDB id order and never overwrites an enriched person', async () => {
    const chain = drizzleChain();

    await repositoryWith({ insert: chain.insert }).upsertStubs([
      { tmdbId: 9, name: 'B', profilePath: null },
      { tmdbId: 3, name: 'A', profilePath: '/a.jpg' },
    ]);

    expect(chain.values).toHaveBeenCalledWith([
      { tmdbId: 3, name: 'A', profilePath: '/a.jpg' },
      { tmdbId: 9, name: 'B', profilePath: null },
    ]);
    const { set, setWhere } = chain.onConflictDoUpdate.mock.calls[0][0];
    expect(toSql(set.profilePath).sql).toBe('COALESCE(excluded.profile_path, people.profile_path)');
    const guard = toSql(setWhere).sql;
    expect(guard).toContain('"details_synced_at" is null');
    expect(guard).toContain('IS DISTINCT FROM');
  });

  it('skips the database when there are no stubs', async () => {
    const chain = drizzleChain();

    await repositoryWith({ insert: chain.insert }).upsertStubs([]);

    expect(chain.insert).not.toHaveBeenCalled();
  });

  it('saves details without overwriting stored values TMDB left out', async () => {
    const chain = drizzleChain([personRow]);

    await repositoryWith({ insert: chain.insert }).saveDetails(details, NOW);

    expect(chain.values).toHaveBeenCalledWith(
      expect.objectContaining({
        detailsSyncedAt: NOW,
        syncFailCount: 0,
        syncRetryAt: null,
        tmdbGoneAt: null,
        syncVersion: PERSON_SYNC_VERSION,
      }),
    );
    const { set } = chain.onConflictDoUpdate.mock.calls[0][0];
    expect(toSql(set.biography).sql).toBe('COALESCE(excluded.biography, people.biography)');
    expect(toSql(set.birthday).sql).toBe('COALESCE(excluded.birthday, people.birthday)');
    expect(toSql(set.alsoKnownAs).sql).toBe(
      "COALESCE(NULLIF(excluded.also_known_as, '{}'::text[]), people.also_known_as)",
    );
    expect(toSql(set.externalIds).sql).toBe(
      "COALESCE(NULLIF(excluded.external_ids, '{}'::jsonb), people.external_ids)",
    );
    expect(toSql(set.biographyLanguage).sql).toContain('WHEN excluded.biography IS NULL');
    expect(toSql(set.biographySource).sql).toBe(
      'CASE WHEN excluded.biography IS NULL THEN people.biography_source ELSE excluded.biography_source END',
    );
    expect(toSql(set.biographySourceUrl).sql).toBe(
      'CASE WHEN excluded.biography IS NULL THEN people.biography_source_url ELSE excluded.biography_source_url END',
    );
  });

  it('counts a failure atomically outside a pending backoff and returns the count', async () => {
    const chain = drizzleChain([{ syncFailCount: 3 }]);

    const failCount = await repositoryWith({ update: chain.update }).recordSyncFailure(
      'person-1',
      NOW,
    );

    expect(failCount).toBe(3);
    expect(toSql(chain.set.mock.calls[0][0].syncFailCount).sql).toBe(
      '"people"."sync_fail_count" + 1',
    );
    expect(toSql(chain.where.mock.calls[0][0]).sql).toContain(
      '"sync_retry_at" is null or "people"."sync_retry_at" <=',
    );
  });

  it('counts nothing while a retry is already scheduled', async () => {
    const chain = drizzleChain([]);

    await expect(
      repositoryWith({ update: chain.update }).recordSyncFailure('person-1', NOW),
    ).resolves.toBeNull();
  });

  it('selects followed people due for sync, never synced first', async () => {
    const chain = drizzleChain([{ tmdbId: 31 }, { tmdbId: 287 }]);

    const tmdbIds = await repositoryWith({ select: chain.select }).findFollowedDueForSync({
      now: NOW,
      syncedBefore: NOW,
      goneCheckedBefore: NOW,
      limit: 50,
    });

    expect(tmdbIds).toEqual([31, 287]);
    const where = toSql(chain.where.mock.calls.at(-1)?.[0]).sql;
    expect(where).toContain('exists');
    expect(where).toContain('"sync_retry_at" is null or "people"."sync_retry_at" <=');
    expect(where).toContain('"credits_synced_at" is null or "people"."credits_synced_at" <');
    expect(toSql(chain.orderBy.mock.calls[0][0]).sql).toContain('ASC NULLS FIRST');
    expect(chain.limit).toHaveBeenCalledWith(50);
  });

  it('counts followed people waiting for a retry', async () => {
    const chain = drizzleChain([{ awaiting: 4 }]);

    await expect(
      repositoryWith({ select: chain.select }).countFollowedAwaitingRetry(NOW),
    ).resolves.toBe(4);
    expect(toSql(chain.where.mock.calls.at(-1)?.[0]).sql).toContain('"sync_retry_at" >');
  });

  it('wraps database failures in DatabaseException', async () => {
    const chain = drizzleChain([], new Error('connection lost'));

    await expect(repositoryWith({ select: chain.select }).findByTmdbId(1)).rejects.toBeInstanceOf(
      DatabaseException,
    );
  });

  it('hands the stub cleanup window to its query', async () => {
    const batch = { scanned: 1000, deleted: 37, lastPersonId: 'id-1000' };
    const stubCleanup = { execute: jest.fn().mockResolvedValue(batch) };
    const window = { afterPersonId: null, limit: 1000, now: new Date('2026-12-17T00:00:00Z') };

    await expect(
      new DrizzlePersonRepository({} as never, stubCleanup as never).deleteStubsCoveredByCredits(
        window,
      ),
    ).resolves.toBe(batch);
    expect(stubCleanup.execute).toHaveBeenCalledWith(window);
  });
});
