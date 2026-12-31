import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { DatabaseException } from '@/common/exceptions/database.exception';

import { EpisodeOriginalTitlesRepository } from './episode-original-titles.repository';

const render = (condition: unknown) => new PgDialect().sqlToQuery(condition as SQL);

const ids = (count: number, from = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `e${String(from + index).padStart(5, '0')}`,
  }));

function selectChain(result: unknown) {
  return {
    from: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest
      .fn()
      .mockReturnValue(result instanceof Error ? Promise.reject(result) : Promise.resolve(result)),
  };
}

function copyDb(batches: number[]) {
  const selects = batches.map((size, index) =>
    selectChain(
      ids(
        size,
        batches.slice(0, index).reduce((sum, n) => sum + n, 0),
      ),
    ),
  );
  const select = jest.fn();
  selects.forEach((chain) => select.mockReturnValueOnce(chain));
  const returning = jest.fn((): Promise<{ id: string }[]> => Promise.resolve([]));
  batches.forEach((size) => returning.mockResolvedValueOnce(ids(size)));
  const where = jest.fn().mockReturnValue({ returning });
  const set = jest.fn().mockReturnValue({ where });
  const db = { select, update: jest.fn().mockReturnValue({ set }) };
  return { db, where, set, selects };
}

describe('EpisodeOriginalTitlesRepository', () => {
  describe('copyUntranslatedTvMazeTitles', () => {
    it('pages by id in chunks of 5000 until a chunk comes back short, and sums the rows', async () => {
      const { db, selects } = copyDb([5000, 5000, 3]);

      const copied = await new EpisodeOriginalTitlesRepository(
        db as never,
      ).copyUntranslatedTvMazeTitles();

      expect(copied).toBe(10003);
      expect(db.update).toHaveBeenCalledTimes(3);
      expect(selects[0].limit).toHaveBeenCalledWith(5000);
      expect(render(selects[0].where.mock.calls[0][0]).sql).not.toContain('"episodes"."id" >');
      const second = render(selects[1].where.mock.calls[0][0]);
      expect(second.sql).toContain('"episodes"."id" >');
      expect(second.params).toContain('e04999');
      expect(render(selects[2].where.mock.calls[0][0]).params).toContain('e09999');
    });

    it('stops without an update when no rows are left', async () => {
      const { db } = copyDb([0]);

      await expect(
        new EpisodeOriginalTitlesRepository(db as never).copyUntranslatedTvMazeTitles(),
      ).resolves.toBe(0);
      expect(db.update).not.toHaveBeenCalled();
    });

    it('re-checks the whole predicate in the update and copies the show language', async () => {
      const { db, where, set } = copyDb([2]);

      await new EpisodeOriginalTitlesRepository(db as never).copyUntranslatedTvMazeTitles();

      const { sql, params } = render(where.mock.calls[0][0]);
      expect(sql).toContain('"episodes"."id" in ($1, $2)');
      expect(params.slice(0, 2)).toEqual(['e00000', 'e00001']);
      expect(sql).toContain('"episodes"."original_title" is null');
      expect(sql).toContain('"episodes"."tmdb_id" is null');
      expect(sql).toMatch(/NOT \(coalesce\("episodes"\."title", ''\) !~/);
      expect(sql).toContain('"media_items"."deleted_at" IS NULL');
      const language = render(set.mock.calls[0][0].originalTitleLanguage);
      expect(language.sql).toContain('SELECT "media_items"."original_language"');
      expect(language.sql).toContain('THEN $');
      expect(language.params).toEqual(expect.arrayContaining(['ja', 'en']));
    });
  });

  describe('findCandidates', () => {
    it('pages unchecked live shows with missing originals and joins their names', async () => {
      const chain = selectChain([
        {
          showId: 's2',
          mediaItemId: 'm2',
          tmdbId: 1418,
          imdbId: 'tt0898266',
          title: 'Теорія великого вибуху',
          originalTitle: 'The Big Bang Theory',
          originalLanguage: 'en',
          releaseDate: new Date('2007-09-24T00:00:00.000Z'),
        },
      ]);
      const db = { select: jest.fn().mockReturnValue(chain) };

      const rows = await new EpisodeOriginalTitlesRepository(db as never).findCandidates({
        cursor: 's1',
        limit: 50,
      });

      expect(rows).toEqual([
        {
          showId: 's2',
          mediaItemId: 'm2',
          tmdbId: 1418,
          imdbId: 'tt0898266',
          originalLanguage: 'en',
          titles: ['The Big Bang Theory', 'Теорія великого вибуху'],
          firstAirYear: 2007,
        },
      ]);
      const { sql, params } = render(chain.where.mock.calls.at(-1)?.[0]);
      expect(sql).toContain('"media_items"."deleted_at" is null');
      expect(sql).toContain('"shows"."episode_original_titles_checked_at" is null');
      expect(params).toContain('s1');
      expect(chain.limit).toHaveBeenCalledWith(50);
    });

    it('wraps database failures in DatabaseException', async () => {
      const db = { select: jest.fn().mockReturnValue(selectChain(new Error('down'))) };

      await expect(
        new EpisodeOriginalTitlesRepository(db as never).findCandidates({ limit: 50 }),
      ).rejects.toBeInstanceOf(DatabaseException);
    });
  });

  describe('findStoredOriginals', () => {
    it('reads originals with their language for TMDB episodes of a live show', async () => {
      const where = jest.fn().mockResolvedValue([
        { tmdbId: 9001, originalTitle: 'Pilot', originalTitleLanguage: 'en' },
        { tmdbId: null, originalTitle: 'Ignored', originalTitleLanguage: 'en' },
      ]);
      const innerJoin = jest.fn();
      const chain = { from: jest.fn().mockReturnValue({ innerJoin }), innerJoin, where };
      innerJoin.mockReturnValue(chain);
      const db = { select: jest.fn().mockReturnValue(chain) };

      await expect(
        new EpisodeOriginalTitlesRepository(db as never).findStoredOriginals(1418),
      ).resolves.toEqual([{ tmdbId: 9001, originalTitle: 'Pilot', originalTitleLanguage: 'en' }]);
      const { sql, params } = render(where.mock.calls[0][0]);
      expect(sql).toContain('"media_items"."deleted_at" is null');
      expect(sql).toContain('"episodes"."tmdb_id" is not null');
      expect(params).toContain(1418);
    });
  });

  describe('fillOriginalTitles', () => {
    it('writes value and language together, chunked by 500, and only where still empty', async () => {
      const execute = jest.fn().mockResolvedValueOnce(ids(500)).mockResolvedValueOnce(ids(1));
      const fills = Array.from({ length: 501 }, (_, index) => ({
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        originalTitle: `Episode name ${index}`,
        originalTitleLanguage: index === 0 ? null : 'en',
      }));

      const applied = await new EpisodeOriginalTitlesRepository({
        execute,
      } as never).fillOriginalTitles(fills);

      expect(applied).toBe(501);
      expect(execute).toHaveBeenCalledTimes(2);
      const { sql, params } = render(execute.mock.calls[0][0]);
      expect(sql).toContain('original_title_language = v.original_title_language');
      expect(sql).toContain('AND e.original_title IS NULL');
      expect(params.slice(0, 3)).toEqual([fills[0].id, 'Episode name 0', null]);
      expect(render(execute.mock.calls[1][0]).params).toEqual([
        fills[500].id,
        'Episode name 500',
        'en',
      ]);
    });

    it('sends nothing for no fills', async () => {
      const execute = jest.fn();

      await expect(
        new EpisodeOriginalTitlesRepository({ execute } as never).fillOriginalTitles([]),
      ).resolves.toBe(0);
      expect(execute).not.toHaveBeenCalled();
    });
  });

  describe('findEpisodesMissingOriginalTitle', () => {
    it('reads empty originals of a live show in season order', async () => {
      const orderBy = jest.fn().mockResolvedValue([]);
      const chain = {
        from: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy,
      };
      const db = { select: jest.fn().mockReturnValue(chain) };

      await new EpisodeOriginalTitlesRepository(db as never).findEpisodesMissingOriginalTitle('s1');

      const { sql, params } = render(chain.where.mock.calls[0][0]);
      expect(sql).toContain('"episodes"."original_title" is null');
      expect(sql).toContain('"media_items"."deleted_at" IS NULL');
      expect(params).toEqual(['s1', 's1']);
    });
  });

  describe('markChecked', () => {
    it('stamps a live show as checked', async () => {
      const where = jest.fn().mockResolvedValue(undefined);
      const set = jest.fn().mockReturnValue({ where });
      const db = { update: jest.fn().mockReturnValue({ set }) };
      const checkedAt = new Date('2026-12-20T08:00:00.000Z');

      await new EpisodeOriginalTitlesRepository(db as never).markChecked('s1', checkedAt);

      expect(set).toHaveBeenCalledWith({ episodeOriginalTitlesCheckedAt: checkedAt });
      const { sql, params } = render(where.mock.calls[0][0]);
      expect(sql).toContain('"media_items"."deleted_at" IS NULL');
      expect(params).toEqual(['s1', 's1']);
    });
  });
});
