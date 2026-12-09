import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { drizzleChain } from '@/modules/people/testing/drizzle-chain.testing';

import { DrizzleTitleCreditsRepository } from './drizzle-title-credits.repository';

const dialect = new PgDialect();

describe('DrizzleTitleCreditsRepository', () => {
  it('reads the credits of a title that is not soft-deleted', async () => {
    const credits = { cast: [], crew: [] };
    const chain = drizzleChain([{ credits }]);

    const result = await new DrizzleTitleCreditsRepository({
      select: chain.select,
    } as never).findByMediaItemId('media-1');

    expect(result).toBe(credits);
    const { sql, params } = dialect.sqlToQuery(chain.where.mock.calls[0][0] as SQL);
    expect(sql).toContain('"deleted_at" is null');
    expect(params).toEqual(['media-1']);
  });

  it('returns null for an unknown title', async () => {
    const chain = drizzleChain([]);

    await expect(
      new DrizzleTitleCreditsRepository({ select: chain.select } as never).findByMediaItemId('x'),
    ).resolves.toBeNull();
  });

  it('pages titles in id order after the cursor', async () => {
    const chain = drizzleChain([]);

    await new DrizzleTitleCreditsRepository({ select: chain.select } as never).findPage({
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

    await new DrizzleTitleCreditsRepository({ select: chain.select } as never).findPage({
      afterMediaItemId: null,
      limit: 200,
    });

    expect(dialect.sqlToQuery(chain.where.mock.calls[0][0] as SQL).sql).not.toContain('"id" >');
  });
});
