import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';

import {
  noSupplementalRatings,
  type SupplementalRatings,
} from '@/modules/ingestion/domain/ports/supplemental-ratings.port';

import { SupplementalRatingsBackfillRepository } from './supplemental-ratings-backfill.repository';

const buildDb = (rows: unknown[] | Error = []) => {
  const terminal = rows instanceof Error ? Promise.reject(rows) : Promise.resolve(rows);
  const chain = {
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnValue(terminal),
  };
  const updateSet = jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) });
  return {
    db: {
      select: jest.fn().mockReturnValue(chain),
      update: jest.fn().mockReturnValue({ set: updateSet }),
    },
    chain,
    updateSet,
  };
};

const renderWhere = (where: jest.Mock) => new PgDialect().sqlToQuery(where.mock.calls[0][0] as SQL);

const window = {
  releasedBy: new Date('2026-12-18T15:00:00.000Z'),
  fetchedBefore: new Date('2026-09-19T15:00:00.000Z'),
  recentReleaseFrom: new Date('2026-11-18T00:00:00.000Z'),
  recentReleaseFetchedBefore: new Date('2026-12-15T15:00:00.000Z'),
  settlingReleaseFrom: new Date('2025-12-18T00:00:00.000Z'),
};

describe('SupplementalRatingsBackfillRepository', () => {
  describe('findCandidates', () => {
    it('pages by id after the cursor with the requested limit', async () => {
      const rows = [{ id: 'media-1', tmdbId: 1, type: MediaType.MOVIE }];
      const { db, chain } = buildDb(rows);
      const result = await new SupplementalRatingsBackfillRepository(db as never).findCandidates({
        ...window,
        cursor: 'cursor-1',
        limit: 250,
      });

      expect(result).toEqual(rows);
      expect(chain.limit).toHaveBeenCalledWith(250);
      const { sql, params } = renderWhere(chain.where);
      expect(sql).toContain('"rt_fetched_at" < $');
      expect(sql).toContain('"id" > $');
      expect(params).toEqual(
        expect.arrayContaining([window.fetchedBefore.toISOString(), 'cursor-1']),
      );
    });

    it('skips movies that are not released yet', async () => {
      const { db, chain } = buildDb([]);
      await new SupplementalRatingsBackfillRepository(db as never).findCandidates({
        ...window,
        limit: 10,
      });

      const { sql, params } = renderWhere(chain.where);
      expect(sql).toContain('not exists (select 1 from "movies"');
      expect(sql).toMatch(/coalesce\("movies"\."theatrical_release_date".*\) > \$/);
      expect(params).toContain(window.releasedBy.toISOString());
    });

    it('skips shows that have not premiered yet', async () => {
      const { db, chain } = buildDb([]);

      await new SupplementalRatingsBackfillRepository(db as never).findCandidates({
        ...window,
        limit: 10,
      });

      const { sql, params } = renderWhere(chain.where);
      expect(sql).toMatch(
        /"media_items"\."type" <> \$\d+ or "media_items"\."release_date" is null or "media_items"\."release_date" <= \$/,
      );
      expect(params).toContain(MediaType.SHOW);
    });

    it('retries titles released recently, dating movies by their cinema or digital release', async () => {
      const { db, chain } = buildDb([]);

      await new SupplementalRatingsBackfillRepository(db as never).findCandidates({
        ...window,
        limit: 10,
      });

      const { sql, params } = renderWhere(chain.where);
      const releaseDate =
        'coalesce((select coalesce("movies"."theatrical_release_date", "movies"."digital_release_date", "media_items"."release_date") from "movies" where "movies"."media_item_id" = "media_items"."id"), "media_items"."release_date")';
      expect(sql).toContain(`${releaseDate} >= $`);
      expect(sql).toContain(`"media_items"."rt_fetched_at" < ${releaseDate}`);
      expect(params).toEqual(
        expect.arrayContaining([
          window.recentReleaseFrom.toISOString(),
          window.recentReleaseFetchedBefore.toISOString(),
        ]),
      );
    });

    it('takes titles without an IMDb rating and every title released in the last year', async () => {
      const { db, chain } = buildDb([]);

      await new SupplementalRatingsBackfillRepository(db as never).findCandidates({
        ...window,
        limit: 10,
      });

      const { sql, params } = renderWhere(chain.where);
      expect(sql).toMatch(
        /\("media_items"\."rating_imdb" is null or "media_items"\."rating_rotten_tomatoes" is null or "media_items"\."rating_rotten_tomatoes_audience" is null or coalesce\(.*\) >= \$\d+\)/,
      );
      expect(params).toContain(window.settlingReleaseFrom.toISOString());
    });

    it('wraps database failures in DatabaseException', async () => {
      const { db } = buildDb(new Error('connection lost'));

      await expect(
        new SupplementalRatingsBackfillRepository(db as never).findCandidates({
          ...window,
          limit: 10,
        }),
      ).rejects.toBeInstanceOf(DatabaseException);
    });
  });

  describe('isFetchDue', () => {
    it('is due when the row matches the candidate conditions', async () => {
      const { db, chain } = buildDb([{ id: 'media-1' }]);

      await expect(
        new SupplementalRatingsBackfillRepository(db as never).isFetchDue('media-1', window),
      ).resolves.toBe(true);

      const { sql, params } = renderWhere(chain.where);
      expect(sql).toContain('"media_items"."id" = $');
      expect(sql).toContain(
        '"rt_fetched_at" < coalesce((select coalesce("movies"."theatrical_release_date"',
      );
      expect(params).toContain('media-1');
    });

    it('is not due when no row matches', async () => {
      const { db } = buildDb([]);

      await expect(
        new SupplementalRatingsBackfillRepository(db as never).isFetchDue('media-1', window),
      ).resolves.toBe(false);
    });
  });

  describe('saveFetchResult', () => {
    const fetchedAt = new Date('2026-02-01T00:00:00.000Z');

    const save = async (
      ratings: Partial<SupplementalRatings>,
      ratingsChangedAt: Date | null = fetchedAt,
    ) => {
      const { db, updateSet } = buildDb();
      await new SupplementalRatingsBackfillRepository(db as never).saveFetchResult('media-1', {
        fetchedAt,
        ratings: { ...noSupplementalRatings(), ...ratings },
        ratingsChangedAt,
      });
      return updateSet.mock.calls[0][0];
    };

    it('writes every rating and the change time', async () => {
      await expect(
        save({
          imdbRating: 7.5,
          imdbVotes: 32791,
          rottenTomatoesCritics: 78,
          rottenTomatoesAudience: 76,
        }),
      ).resolves.toEqual({
        rtFetchedAt: fetchedAt,
        ratingImdb: 7.5,
        voteCountImdb: 32791,
        ratingRottenTomatoes: 78,
        ratingRottenTomatoesAudience: 76,
        updatedAt: fetchedAt,
      });
    });

    it.each([
      [{ imdbRating: 7.5 }, { ratingImdb: 7.5 }],
      [{ rottenTomatoesCritics: 78 }, { ratingRottenTomatoes: 78 }],
      [{ rottenTomatoesAudience: 80 }, { ratingRottenTomatoesAudience: 80 }],
    ])('keeps the stored ratings when only %j is returned', async (ratings, written) => {
      await expect(save(ratings)).resolves.toEqual({
        rtFetchedAt: fetchedAt,
        updatedAt: fetchedAt,
        ...written,
      });
    });

    it('stamps only rtFetchedAt when nothing changed', async () => {
      await expect(save({}, null)).resolves.toEqual({ rtFetchedAt: fetchedAt });
    });
  });
});
