import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';
import { type SourceWritesPort } from '@/modules/shared/contracts';
import { createPlainSourceWrites } from '@/modules/shared/contracts/source-writes.testing';

import { EnglishTitlesRepository } from './english-titles.repository';

const render = (condition: unknown) => new PgDialect().sqlToQuery(condition as SQL);

const selectDb = (rows: unknown[] | Error) => {
  const chain = {
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest
      .fn()
      .mockReturnValue(rows instanceof Error ? Promise.reject(rows) : Promise.resolve(rows)),
  };
  return { db: { select: jest.fn().mockReturnValue(chain) }, chain };
};

const noWrites = {} as SourceWritesPort;

describe('EnglishTitlesRepository', () => {
  describe('findCandidates', () => {
    it('pages unchecked live titles whose non-Latin original differs from the title', async () => {
      const rows = [{ mediaItemId: 'm2', tmdbId: 95479, type: MediaType.SHOW }];
      const { db, chain } = selectDb(rows);

      const result = await new EnglishTitlesRepository(db as never, noWrites).findCandidates({
        cursor: 'm1',
        limit: 100,
      });

      expect(result).toEqual(rows);
      expect(chain.limit).toHaveBeenCalledWith(100);
      const { sql, params } = render(chain.where.mock.calls[0][0]);
      expect(sql).toContain('"english_title" is null');
      expect(sql).toContain('"english_title_checked_at" is null');
      expect(sql).toContain('regexp_replace(coalesce("media_items"."original_title"');
      expect(sql).toContain(
        'lower(btrim("media_items"."original_title")) <> lower(btrim("media_items"."title"))',
      );
      expect(sql).toContain('"media_items"."deleted_at" is null');
      expect(params).toContain('m1');
    });

    it('wraps database failures in DatabaseException', async () => {
      const { db } = selectDb(new Error('connection lost'));

      await expect(
        new EnglishTitlesRepository(db as never, noWrites).findCandidates({ limit: 100 }),
      ).rejects.toBeInstanceOf(DatabaseException);
    });
  });

  describe('findStoredEnglishTitle', () => {
    it('reads the live title by type and TMDB id with its last check', async () => {
      const stored = {
        mediaItemId: 'm1',
        englishTitle: null,
        originalTitle: '呪術廻戦',
        checkedAt: new Date('2026-12-01T00:00:00.000Z'),
      };
      const { db, chain } = selectDb([stored]);

      await expect(
        new EnglishTitlesRepository(db as never, noWrites).findStoredEnglishTitle(
          MediaType.SHOW,
          95479,
        ),
      ).resolves.toEqual(stored);
      const { sql, params } = render(chain.where.mock.calls[0][0]);
      expect(sql).toContain('"media_items"."deleted_at" is null');
      expect(params).toEqual(expect.arrayContaining([MediaType.SHOW, 95479]));
    });

    it('returns null when the title is not stored yet', async () => {
      const { db } = selectDb([]);

      await expect(
        new EnglishTitlesRepository(db as never, noWrites).findStoredEnglishTitle(
          MediaType.MOVIE,
          1,
        ),
      ).resolves.toBeNull();
    });
  });

  describe('saveEnglishTitle', () => {
    it('keeps a stored title when TMDB has none and marks the title checked', async () => {
      const where = jest.fn().mockResolvedValue(undefined);
      const set = jest.fn().mockReturnValue({ where });
      const db = { update: jest.fn().mockReturnValue({ set }) };
      const checkedAt = new Date('2026-12-19T08:00:00.000Z');

      const sourceWrites = createPlainSourceWrites({ transaction: (run) => run(db as never) });
      const writeTitle = jest.spyOn(sourceWrites, 'writeTitle');

      await new EnglishTitlesRepository({} as never, sourceWrites).saveEnglishTitle(
        { mediaItemId: 'm1', type: MediaType.SHOW, tmdbId: 95479 },
        null,
        checkedAt,
      );

      expect(writeTitle).toHaveBeenCalledWith(
        { type: MediaType.SHOW, tmdbId: 95479, seasons: null },
        expect.any(Function),
      );

      const [values] = set.mock.calls[0];
      expect(values.englishTitleCheckedAt).toBe(checkedAt);
      const { sql } = render(values.englishTitle);
      expect(sql).toContain('COALESCE($1, "media_items"."english_title")');
      expect(render(where.mock.calls[0][0]).params).toEqual(['m1']);
    });
  });
});
