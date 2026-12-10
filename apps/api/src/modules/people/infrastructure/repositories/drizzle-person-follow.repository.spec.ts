import { Test } from '@nestjs/testing';
import { PgDialect } from 'drizzle-orm/pg-core';

import { DatabaseException } from '@/common/exceptions/database.exception';
import { DATABASE_CONNECTION } from '@/database/database.module';

import { DrizzlePersonFollowRepository } from './drizzle-person-follow.repository';

const createThenable = (resolveWith: unknown = [], rejectWith?: Error): Record<string, unknown> => {
  const thenable: Record<string, unknown> = {};
  [
    'select',
    'from',
    'where',
    'limit',
    'offset',
    'orderBy',
    'insert',
    'values',
    'returning',
    'onConflictDoUpdate',
    'delete',
    'innerJoin',
  ].forEach((method) => {
    thenable[method] = jest.fn().mockReturnValue(thenable);
  });
  thenable.then = (
    resolve: (value: unknown) => unknown,
    reject: (reason: unknown) => unknown,
  ): Promise<unknown> =>
    rejectWith
      ? Promise.reject(rejectWith).catch(reject)
      : Promise.resolve(resolveWith).then(resolve);
  return thenable;
};

describe('DrizzlePersonFollowRepository', () => {
  let repository: DrizzlePersonFollowRepository;
  let db: Record<string, jest.Mock>;
  const followedAt = new Date('2026-12-01T10:00:00.000Z');

  const build = async (): Promise<void> => {
    const moduleRef = await Test.createTestingModule({
      providers: [DrizzlePersonFollowRepository, { provide: DATABASE_CONNECTION, useValue: db }],
    }).compile();
    repository = moduleRef.get(DrizzlePersonFollowRepository);
  };

  beforeEach(() => {
    db = { select: jest.fn(), insert: jest.fn(), delete: jest.fn() };
  });

  describe('findPersonRef', () => {
    it('returns the first matching person', async () => {
      const row = {
        personId: 'p1',
        tmdbId: 10,
        knownForDepartment: 'Acting',
        baselineAt: null,
      };
      db.select.mockReturnValue(createThenable([row]));
      await build();

      await expect(repository.findPersonRef(10)).resolves.toEqual(row);
    });

    it('returns null for an unknown person', async () => {
      db.select.mockReturnValue(createThenable([]));
      await build();

      await expect(repository.findPersonRef(10)).resolves.toBeNull();
    });
  });

  describe('upsert', () => {
    it('maps the stored row to a follow', async () => {
      db.insert.mockReturnValue(
        createThenable([
          {
            userId: 'u1',
            personId: 'p1',
            notifyGroups: ['acting'],
            createdAt: followedAt,
            id: 'x',
          },
        ]),
      );
      await build();

      await expect(repository.upsert('u1', 'p1', ['acting' as never])).resolves.toEqual({
        userId: 'u1',
        personId: 'p1',
        notifyGroups: ['acting'],
        createdAt: followedAt,
      });
    });

    const storedRow = {
      userId: 'u1',
      personId: 'p1',
      notifyGroups: ['acting'],
      createdAt: followedAt,
    };

    it('replaces the roles of an existing follow when they are given', async () => {
      const chain = createThenable([storedRow]);
      db.insert.mockReturnValue(chain);
      await build();

      await repository.upsert('u1', 'p1', ['acting' as never]);

      expect(chain.values).toHaveBeenCalledWith({
        userId: 'u1',
        personId: 'p1',
        notifyGroups: ['acting'],
      });
      expect(chain.onConflictDoUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ set: { notifyGroups: ['acting'] } }),
      );
    });

    it('resets an existing follow to all roles on an explicit null', async () => {
      const chain = createThenable([{ ...storedRow, notifyGroups: null }]);
      db.insert.mockReturnValue(chain);
      await build();

      await repository.upsert('u1', 'p1', null);

      expect(chain.onConflictDoUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ set: { notifyGroups: null } }),
      );
    });

    it('keeps the roles of an existing follow when none are given and starts a new one with all roles', async () => {
      const chain = createThenable([storedRow]);
      db.insert.mockReturnValue(chain);
      await build();

      await repository.upsert('u1', 'p1');

      expect(chain.values).toHaveBeenCalledWith({
        userId: 'u1',
        personId: 'p1',
        notifyGroups: null,
      });
      expect(chain.onConflictDoUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ set: { userId: 'u1' } }),
      );
    });

    it('wraps database failures', async () => {
      db.insert.mockReturnValue(createThenable([], new Error('boom')));
      await build();

      await expect(repository.upsert('u1', 'p1', null)).rejects.toBeInstanceOf(DatabaseException);
    });
  });

  describe('remove', () => {
    it('deletes without failing when nothing matched', async () => {
      db.delete.mockReturnValue(createThenable([]));
      db.select.mockReturnValue(createThenable([]));
      await build();

      await expect(repository.remove('u1', 99)).resolves.toBeUndefined();
      expect(db.delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('findSettings', () => {
    it('returns the roles and the follow date of the followed person', async () => {
      const row = { tmdbId: 10, notifyGroups: ['directing'], followedAt };
      db.select.mockReturnValue(createThenable([row]));
      await build();

      await expect(repository.findSettings('u1', 10)).resolves.toEqual(row);
    });

    it('returns null when the person is not followed, unknown or adult', async () => {
      db.select.mockReturnValue(createThenable([]));
      await build();

      await expect(repository.findSettings('u1', 10)).resolves.toBeNull();
    });

    it('reads one row in one query', async () => {
      const chain = createThenable([]);
      db.select.mockReturnValue(chain);
      await build();

      await repository.findSettings('u1', 10);

      expect(db.select).toHaveBeenCalledTimes(1);
      expect(chain.limit).toHaveBeenCalledWith(1);
    });

    it('wraps database failures', async () => {
      db.select.mockReturnValue(createThenable([], new Error('boom')));
      await build();

      await expect(repository.findSettings('u1', 10)).rejects.toBeInstanceOf(DatabaseException);
    });
  });

  describe('findPage', () => {
    it('returns the page with the total count', async () => {
      const row = {
        personId: 'p1',
        tmdbId: 10,
        name: 'Ann',
        profilePath: null,
        knownForDepartment: 'Acting',
        notifyGroups: null,
        followedAt,
      };
      db.select
        .mockReturnValueOnce(createThenable([row]))
        .mockReturnValueOnce(createThenable([{ total: 7 }]));
      await build();

      await expect(repository.findPage('u1', { limit: 1, offset: 0 })).resolves.toEqual({
        total: 7,
        items: [row],
      });
    });

    it('reports a zero total when the count returns nothing', async () => {
      db.select.mockReturnValueOnce(createThenable([])).mockReturnValueOnce(createThenable([]));
      await build();

      await expect(repository.findPage('u1', { limit: 1, offset: 0 })).resolves.toEqual({
        total: 0,
        items: [],
      });
    });
  });

  describe('findTmdbIds', () => {
    it('returns TMDB ids in follow order', async () => {
      db.select.mockReturnValue(createThenable([{ tmdbId: 3 }, { tmdbId: 1 }]));
      await build();

      await expect(repository.findTmdbIds('u1')).resolves.toEqual([3, 1]);
    });
  });

  describe('adult people', () => {
    const whereOf = (query: Record<string, unknown>): { sql: string; params: unknown[] } =>
      new PgDialect().sqlToQuery((query.where as jest.Mock).mock.calls[0][0]);

    const notAdult = {
      sql: expect.stringContaining('"people"."is_adult" = $') as unknown,
      params: expect.arrayContaining([false]) as unknown,
    };

    it('looks a person up only when not adult', async () => {
      const query = createThenable([]);
      db.select.mockReturnValue(query);
      await build();

      await repository.findPersonRef(10);

      expect(whereOf(query)).toMatchObject(notAdult);
    });

    it('pages and counts only followed people that are not adult', async () => {
      const pageQuery = createThenable([]);
      const countQuery = createThenable([{ total: 0 }]);
      db.select.mockReturnValueOnce(pageQuery).mockReturnValueOnce(countQuery);
      await build();

      await repository.findPage('u1', { limit: 5, offset: 0 });

      expect(whereOf(pageQuery)).toMatchObject(notAdult);
      expect(whereOf(countQuery)).toMatchObject(notAdult);
    });

    it('lists TMDB ids only of people that are not adult', async () => {
      const query = createThenable([]);
      db.select.mockReturnValue(query);
      await build();

      await repository.findTmdbIds('u1');

      expect(whereOf(query)).toMatchObject(notAdult);
    });
  });
});
