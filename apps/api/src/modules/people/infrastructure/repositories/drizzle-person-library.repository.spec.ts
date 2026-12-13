import { Test } from '@nestjs/testing';
import { PgDialect } from 'drizzle-orm/pg-core';

import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';
import { DATABASE_CONNECTION } from '@/database/database.module';

import { DrizzlePersonLibraryRepository } from './drizzle-person-library.repository';

const createThenable = (resolveWith: unknown = [], rejectWith?: Error): Record<string, unknown> => {
  const thenable: Record<string, unknown> = {};
  ['select', 'from', 'where', 'limit', 'orderBy', 'groupBy', 'innerJoin', 'leftJoin'].forEach(
    (method) => {
      thenable[method] = jest.fn().mockReturnValue(thenable);
    },
  );
  thenable.then = (
    resolve: (value: unknown) => unknown,
    reject: (reason: unknown) => unknown,
  ): Promise<unknown> =>
    rejectWith
      ? Promise.reject(rejectWith).catch(reject)
      : Promise.resolve(resolveWith).then(resolve);
  return thenable;
};

describe('DrizzlePersonLibraryRepository', () => {
  let repository: DrizzlePersonLibraryRepository;
  let db: { select: jest.Mock };

  const build = async (): Promise<void> => {
    const moduleRef = await Test.createTestingModule({
      providers: [DrizzlePersonLibraryRepository, { provide: DATABASE_CONNECTION, useValue: db }],
    }).compile();
    repository = moduleRef.get(DrizzlePersonLibraryRepository);
  };

  beforeEach(() => {
    db = { select: jest.fn() };
  });

  describe('findCredits', () => {
    it('maps rows to library credits', async () => {
      db.select.mockReturnValue(
        createThenable([
          {
            mediaType: MediaType.MOVIE,
            titleTmdbId: 1,
            creditGroups: ['acting'],
            releaseDate: '2020-01-01',
            episodeCount: null,
            character: null,
            billingOrder: null,
            voteCount: null,
            voteAverage: null,
            knownForRank: null,
            mediaItemId: null,
            mediaTitle: null,
            mediaSlug: null,
            mediaPosterPath: null,
            mediaReleaseDate: null,
            state: null,
          },
        ]),
      );
      await build();

      const credits = await repository.findCredits('u1', 'p1');

      expect(credits).toHaveLength(1);
      expect(credits[0].catalogTitle).toBeNull();
    });

    it('wraps database failures', async () => {
      db.select.mockReturnValue(createThenable([], new Error('boom')));
      await build();

      await expect(repository.findCredits('u1', 'p1')).rejects.toBeInstanceOf(DatabaseException);
    });
  });

  describe('findSummaries', () => {
    const groupRow = (tmdbId: number, overrides: Record<string, unknown> = {}) => ({
      tmdbId,
      allTotal: 0,
      allInCatalog: 0,
      allSeen: 0,
      acting: { total: 0, inCatalog: 0, seen: 0 },
      directing: { total: 0, inCatalog: 0, seen: 0 },
      writing: { total: 0, inCatalog: 0, seen: 0 },
      creator: { total: 0, inCatalog: 0, seen: 0 },
      ...overrides,
    });

    it('skips the query without people', async () => {
      await build();

      await expect(repository.findSummaries('u1', [], '2026-12-09')).resolves.toEqual(new Map());
      expect(db.select).not.toHaveBeenCalled();
    });

    it('keeps only the groups that have credits, in the canonical order', async () => {
      db.select.mockReturnValue(
        createThenable([
          groupRow(10, {
            allTotal: 6,
            allInCatalog: 4,
            allSeen: 2,
            creator: { total: 2, inCatalog: 1, seen: 0 },
            acting: { total: 5, inCatalog: 3, seen: 2 },
          }),
        ]),
      );
      await build();

      const summaries = await repository.findSummaries('u1', [10, 11], '2026-12-09');

      expect(summaries.get(10)?.groups).toEqual([
        { group: 'acting', seen: 2, total: 5, inCatalog: 3 },
        { group: 'creator', seen: 0, total: 2, inCatalog: 1 },
      ]);
      expect(summaries.has(11)).toBe(false);
    });

    it('counts a credit of several groups once in the all-credit totals', async () => {
      db.select.mockReturnValue(
        createThenable([
          groupRow(10, {
            allTotal: 3,
            allInCatalog: 2,
            allSeen: 1,
            acting: { total: 3, inCatalog: 2, seen: 1 },
            directing: { total: 3, inCatalog: 2, seen: 1 },
          }),
        ]),
      );
      await build();

      const summaries = await repository.findSummaries('u1', [10], '2026-12-09');

      expect(summaries.get(10)?.totals).toEqual({ seen: 1, total: 3, inCatalog: 2 });
    });

    it('reads every person of the page in one query', async () => {
      db.select.mockReturnValue(createThenable([]));
      await build();

      await repository.findSummaries('u1', [10, 11, 12], '2026-12-09');

      expect(db.select).toHaveBeenCalledTimes(1);
    });
  });

  describe('findUpcomingCandidates', () => {
    it('skips the query for an empty person filter', async () => {
      await build();

      await expect(repository.findUpcomingCandidates('u1', '2026-12-09', [])).resolves.toEqual([]);
      expect(db.select).not.toHaveBeenCalled();
    });

    it('never reads credits of adult people', async () => {
      const query = createThenable([]);
      db.select.mockReturnValue(query);
      await build();

      await repository.findUpcomingCandidates('u1', '2026-12-09', null);

      const { sql, params } = new PgDialect().sqlToQuery(
        (query.where as jest.Mock).mock.calls[0][0],
      );
      expect(sql).toContain('"people"."is_adult" = $');
      expect(params).toContain(false);
    });

    it('applies the followed roles before the row cap', async () => {
      const query = createThenable([]);
      db.select.mockReturnValue(query);
      await build();

      await repository.findUpcomingCandidates('u1', '2026-12-09', null);

      const { sql } = new PgDialect().sqlToQuery((query.where as jest.Mock).mock.calls[0][0]);
      expect(sql).toContain(
        '("user_person_follows"."notify_groups" is null or "person_credits"."credit_groups" && "user_person_follows"."notify_groups")',
      );
      expect(query.where).toHaveBeenCalledTimes(1);
      expect(query.limit).toHaveBeenCalledTimes(1);
    });

    it('maps rows and renames the catalog slug', async () => {
      db.select.mockReturnValue(
        createThenable([
          {
            personTmdbId: 10,
            personName: 'Ann',
            personProfilePath: null,
            notifyGroups: null,
            mediaType: MediaType.SHOW,
            titleTmdbId: 2,
            creditGroups: ['creator'],
            character: null,
            title: 'T',
            posterPath: null,
            releaseDate: null,
            popularity: null,
            mediaItemId: 'media-1',
            mediaSlug: 'slug',
          },
        ]),
      );
      await build();

      const [candidate] = await repository.findUpcomingCandidates('u1', '2026-12-09', null);

      expect(candidate.catalogMedia).toEqual({ id: 'media-1', slug: 'slug' });
    });
  });
});
