import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';
import * as schema from '@/database/schema';

import { TitleCreditsRefreshRepository } from './title-credits-refresh.repository';

const STORED_CREDITS_SUBQUERY =
  'select 1 from "media_item_credits" where "media_item_credits"."media_item_id" = "media_items"."id"';

const dialect = new PgDialect();
const queryBuilder = drizzle.mock({ schema });

function recordingDb(rows: unknown[] | Error) {
  const result = rows instanceof Error ? Promise.reject(rows) : Promise.resolve(rows);
  result.catch(() => undefined);
  const chain = {
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnValue(result),
    limit: jest.fn().mockReturnValue(result),
  };
  const select = jest.fn((fields: Record<string, SQL>) =>
    'one' in fields ? queryBuilder.select(fields) : chain,
  );
  const render = (fragment: unknown) => dialect.sqlToQuery(fragment as SQL);
  return {
    db: { select },
    where: () => render(chain.where.mock.calls[0][0]),
    selected: (field: string) => render(select.mock.calls.at(-1)![0][field]).sql,
    order: () => chain.orderBy.mock.calls[0].map((part: unknown) => render(part).sql),
  };
}

describe('TitleCreditsRefreshRepository', () => {
  it('finds a ready title with whether it has stored credits', async () => {
    const row = {
      mediaItemId: 'media-1',
      tmdbId: 550,
      type: MediaType.MOVIE,
      fullCreditsStored: false,
    };
    const { db, where, selected } = recordingDb([row]);

    await expect(
      new TitleCreditsRefreshRepository(db as never).findTarget('media-1'),
    ).resolves.toEqual(row);
    expect(selected('fullCreditsStored')).toBe(`exists ((${STORED_CREDITS_SUBQUERY}))`);
    const { sql, params } = where();
    expect(sql).toContain('"media_items"."ingestion_status" = $');
    expect(sql).toContain('"media_items"."deleted_at" is null');
    expect(params).toEqual(expect.arrayContaining(['media-1', 'ready']));
  });

  it('gives null for a title that is not ready or was deleted', async () => {
    const { db } = recordingDb([]);

    await expect(
      new TitleCreditsRefreshRepository(db as never).findTarget('media-1'),
    ).resolves.toBeNull();
  });

  it('lists ready titles without credits, trending then popular first', async () => {
    const { db, where, order } = recordingDb([{ id: 'm-2' }, { id: 'm-1' }]);

    await expect(
      new TitleCreditsRefreshRepository(db as never).findTitlesWithoutCredits(),
    ).resolves.toEqual(['m-2', 'm-1']);
    expect(where().sql).toContain(`not exists (${STORED_CREDITS_SUBQUERY})`);
    expect(order()).toEqual([
      '"media_items"."trending_rank" asc nulls last',
      '"media_items"."popularity" desc nulls last',
      '"media_items"."id" asc',
    ]);
  });

  it('wraps database failures in DatabaseException', async () => {
    const { db } = recordingDb(new Error('connection lost'));

    await expect(
      new TitleCreditsRefreshRepository(db as never).findTitlesWithoutCredits(),
    ).rejects.toBeInstanceOf(DatabaseException);
  });
});
