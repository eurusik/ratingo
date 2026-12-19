import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { EpisodeOriginalTitlesRepository } from './episode-original-titles.repository';

const render = (condition: unknown) => new PgDialect().sqlToQuery(condition as SQL);

const ids = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `e${index}` }));

function copyDb(batches: number[]) {
  const selectChain = {
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
  };
  const returning = jest.fn();
  batches.forEach((size) => returning.mockResolvedValueOnce(ids(size)));
  const where = jest.fn().mockReturnValue({ returning });
  const set = jest.fn().mockReturnValue({ where });
  const db = {
    select: jest.fn().mockReturnValue(selectChain),
    update: jest.fn().mockReturnValue({ set }),
  };
  return { db, where, selectChain };
}

describe('EpisodeOriginalTitlesRepository', () => {
  describe('copyUntranslatedTvMazeTitles', () => {
    it('updates in chunks of 5000 until a chunk comes back short, and sums the rows', async () => {
      const { db, selectChain } = copyDb([5000, 5000, 3]);

      const copied = await new EpisodeOriginalTitlesRepository(
        db as never,
      ).copyUntranslatedTvMazeTitles();

      expect(copied).toBe(10003);
      expect(db.update).toHaveBeenCalledTimes(3);
      expect(selectChain.limit).toHaveBeenCalledWith(5000);
    });

    it('re-checks the whole predicate in the update, so a fresh original is never overwritten', async () => {
      const { db, where } = copyDb([0]);

      await new EpisodeOriginalTitlesRepository(db as never).copyUntranslatedTvMazeTitles();

      const { sql } = render(where.mock.calls[0][0]);
      expect(sql).toContain('"episodes"."id" in $1');
      expect(sql).toContain('"episodes"."original_title" is null');
      expect(sql).toContain('"episodes"."tmdb_id" is null');
      expect(sql).toMatch(/NOT \(coalesce\("episodes"\."title", ''\) !~/);
      expect(sql).toContain('!~*');
    });
  });
});
