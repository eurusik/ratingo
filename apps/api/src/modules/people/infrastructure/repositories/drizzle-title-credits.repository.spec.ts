import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { drizzleChain } from '@/modules/people/testing/drizzle-chain.testing';
import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { DrizzleTitleCreditsRepository } from './drizzle-title-credits.repository';

const dialect = new PgDialect();

describe('DrizzleTitleCreditsRepository', () => {
  it('reads the credits of a title that is not soft-deleted', async () => {
    const credits = { cast: [], crew: [] };
    const chain = drizzleChain([{ credits }]);

    const result = await new DrizzleTitleCreditsRepository(
      { select: chain.select } as never,
      {} as never,
    ).findByMediaItemId('media-1');

    expect(result).toBe(credits);
    const { sql, params } = dialect.sqlToQuery(chain.where.mock.calls[0][0] as SQL);
    expect(sql).toContain('"deleted_at" is null');
    expect(params).toEqual(['media-1']);
  });

  it('reads each person of the full cast and crew once, skipping a deleted title', async () => {
    const person = { tmdbId: 7, name: 'Bill Hader', profilePath: null };
    const { db, queries } = recordingDatabase([[[7, 'Bill Hader', null]]]);

    const result = await new DrizzleTitleCreditsRepository(db, {} as never).findFullCreditPeople(
      'media-1',
    );

    expect(result).toEqual([person]);
    expect(queries[0].sql).toContain('select distinct on ("media_item_credits"."person_tmdb_id")');
    expect(queries[0].sql).toContain('"media_items"."deleted_at" is null');
    expect(queries[0].params).toEqual(['media-1']);
  });

  it('asks the credited identity query for a person', async () => {
    const identity = { tmdbId: 7, name: 'Kriti Sanon', profilePath: null };
    const creditedIdentity = { execute: jest.fn().mockResolvedValue(identity) };

    const result = await new DrizzleTitleCreditsRepository(
      {} as never,
      creditedIdentity as never,
    ).findCreditedIdentity(7);

    expect(result).toBe(identity);
    expect(creditedIdentity.execute).toHaveBeenCalledWith(7);
  });

  it('returns null for an unknown title', async () => {
    const chain = drizzleChain([]);

    await expect(
      new DrizzleTitleCreditsRepository(
        { select: chain.select } as never,
        {} as never,
      ).findByMediaItemId('x'),
    ).resolves.toBeNull();
  });

  it('pages titles in id order after the cursor', async () => {
    const chain = drizzleChain([]);

    await new DrizzleTitleCreditsRepository(
      { select: chain.select } as never,
      {} as never,
    ).findPage({
      afterMediaItemId: 'media-5',
      limit: 200,
    });

    const { sql, params } = dialect.sqlToQuery(chain.where.mock.calls[0][0] as SQL);
    expect(sql).toContain('"id" >');
    expect(params).toEqual(['media-5']);
    expect(chain.limit).toHaveBeenCalledWith(200);
  });

  it('starts from the first title without a cursor', async () => {
    const chain = drizzleChain([]);

    await new DrizzleTitleCreditsRepository(
      { select: chain.select } as never,
      {} as never,
    ).findPage({
      afterMediaItemId: null,
      limit: 200,
    });

    expect(dialect.sqlToQuery(chain.where.mock.calls[0][0] as SQL).sql).not.toContain('"id" >');
  });
});
