import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { movementTargetsOf } from '@/modules/insights/domain/policies/movement-snapshots.policy';

import { DrizzleInsightsRepository } from './drizzle-insights.repository';

const TODAY = utcDateFromDayId('20261217');
const WINDOW = 30;
const TARGETS = movementTargetsOf(TODAY, WINDOW);

function media(id: string) {
  return {
    id,
    title: id,
    originalTitle: null,
    type: 'movie',
    slug: id,
    posterPath: 'p.jpg',
    backdropPath: 'b.jpg',
    rating: 7,
    voteCount: 100,
  };
}

function point(mediaItemId: string, snapshotDate: Date, totalWatchers: number) {
  return { mediaItemId, snapshotDate, totalWatchers };
}

function setup(points: unknown[] | Error) {
  const where = jest.fn((condition: SQL) => {
    if (where.mock.calls.length === 1) {
      return points instanceof Error ? Promise.reject(points) : Promise.resolve(points);
    }
    const ids = new PgDialect().sqlToQuery(condition).params as string[];
    return Promise.resolve(ids.map(media));
  });
  const chain = { from: jest.fn(), innerJoin: jest.fn(), where };
  chain.from.mockReturnValue(chain);
  chain.innerJoin.mockReturnValue(chain);
  const db = { select: jest.fn().mockReturnValue(chain) };
  return { repository: new DrizzleInsightsRepository(db as never), where };
}

describe('DrizzleInsightsRepository', () => {
  describe('getMovements', () => {
    it('calculates risers and fallers', async () => {
      const { repository } = setup([
        point('riser-id', TARGETS.prev2, 10000),
        point('riser-id', TARGETS.prev, 11000),
        point('riser-id', TARGETS.now, 16000),
        point('faller-id', TARGETS.prev2, 10000),
        point('faller-id', TARGETS.prev, 15000),
        point('faller-id', TARGETS.now, 16000),
        point('new-id', TARGETS.prev2, 0),
        point('new-id', TARGETS.prev, 0),
        point('new-id', TARGETS.now, 1000),
      ]);

      const result = await repository.getMovements(TARGETS, 10);

      const riser = result.risers.find((r) => r.id === 'riser-id');
      expect(riser!.stats).toMatchObject({
        deltaWatchers: 4000,
        growthPrev: 1000,
        growthCurrent: 5000,
        isNewInTrends: false,
      });
      const faller = result.fallers.find((r) => r.id === 'faller-id');
      expect(faller!.stats).toMatchObject({ deltaWatchers: -4000, growthPrev: 5000 });
      const newItem = result.risers.find((r) => r.id === 'new-id');
      expect(newItem!.stats).toMatchObject({
        deltaWatchers: 1000,
        deltaPercent: null,
        isNewInTrends: true,
      });
    });

    it('filters out insignificant fallers', async () => {
      const { repository } = setup([
        point('tiny-id', TARGETS.prev2, 100),
        point('tiny-id', TARGETS.prev, 150),
        point('tiny-id', TARGETS.now, 180),
      ]);

      const result = await repository.getMovements(TARGETS, 10);

      expect(result).toEqual({ risers: [], fallers: [] });
    });

    it('skips items with a missing snapshot instead of treating it as 0', async () => {
      const { repository } = setup([
        point('only-today', TARGETS.now, 50000),
        point('no-prev', TARGETS.prev2, 1000),
        point('no-prev', TARGETS.now, 90000),
        point('complete', TARGETS.prev2, 1000),
        point('complete', TARGETS.prev, 1100),
        point('complete', TARGETS.now, 1500),
      ]);

      const result = await repository.getMovements(TARGETS, 10);

      expect([...result.risers, ...result.fallers].map((item) => item.id)).toEqual(['complete']);
    });

    it('uses the weekly point of the week before a target older than the daily window', async () => {
      const yearly = movementTargetsOf(TODAY, 365);
      const { repository } = setup([
        point('weekly', addUtcDays(yearly.prev2, -3), 1000),
        point('weekly', addUtcDays(yearly.prev2, 1), 999999),
        point('weekly', addUtcDays(yearly.prev, -6), 1100),
        point('weekly', yearly.now, 1500),
      ]);

      const result = await repository.getMovements(yearly, 10);

      expect(result.risers[0].stats).toMatchObject({ growthPrev: 100, growthCurrent: 400 });
    });

    it('reads exactly the target days of a window inside the daily retention', async () => {
      const { repository, where } = setup([]);

      await repository.getMovements(TARGETS, 10);

      const { sql, params } = new PgDialect().sqlToQuery(where.mock.calls[0][0] as SQL);
      expect(sql).toContain('"media_watchers_snapshots"."snapshot_date" between $');
      expect(params).toEqual(
        expect.arrayContaining([TARGETS.now.toISOString(), TARGETS.prev2.toISOString()]),
      );
      expect(params).not.toContain(addUtcDays(TARGETS.now, -6).toISOString());
      expect(where).toHaveBeenCalledTimes(1);
    });

    it('reads the media of the listed risers and fallers only', async () => {
      const { repository, where } = setup(
        ['a', 'b', 'c'].flatMap((id, index) => [
          point(id, TARGETS.prev2, 1000),
          point(id, TARGETS.prev, 1100),
          point(id, TARGETS.now, 1300 + index * 100),
        ]),
      );

      const result = await repository.getMovements(TARGETS, 1);

      expect(result.risers.map((item) => item.id)).toEqual(['c']);
      const mediaQuery = new PgDialect().sqlToQuery(where.mock.calls[1][0] as SQL);
      expect(mediaQuery.params).toEqual(['c']);
    });

    it('propagates database errors as DatabaseException', async () => {
      const { repository } = setup(new Error('boom'));

      await expect(repository.getMovements(TARGETS, 10)).rejects.toMatchObject({
        message: expect.stringContaining('insights movements'),
      });
    });
  });
});
