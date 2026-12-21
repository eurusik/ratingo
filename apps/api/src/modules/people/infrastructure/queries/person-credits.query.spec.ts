import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PERSON_CREDITS_SORT } from '@/modules/people/domain/constants/person-page.constants';

import { creditRow, queryChain } from './_query-chain.testing';
import { PersonCreditsQuery } from './person-credits.query';

const filter = {
  group: CREDIT_GROUP.ACTING,
  upcoming: false,
  sort: PERSON_CREDITS_SORT.NEWEST,
  limit: 2,
  offset: 4,
};

describe('PersonCreditsQuery', () => {
  const setup = (rows: unknown[]) => {
    const chain = queryChain(rows);
    const db = { select: jest.fn().mockReturnValue(chain) };
    return { query: new PersonCreditsQuery(db as never), chain };
  };

  it('asks for one extra row to learn whether more pages exist', async () => {
    const { query, chain } = setup([
      creditRow({ titleTmdbId: 1 }),
      creditRow({ titleTmdbId: 2 }),
      creditRow({ titleTmdbId: 3 }),
    ]);

    const slice = await query.execute('p1', filter, '2026-12-09');

    expect(chain.limit).toHaveBeenCalledWith(3);
    expect(chain.offset).toHaveBeenCalledWith(4);
    expect(slice.hasMore).toBe(true);
    expect(slice.items.map((item) => item.credit.titleTmdbId)).toEqual([1, 2]);
  });

  it('reports no more pages when the extra row is missing', async () => {
    const { query } = setup([creditRow({ titleTmdbId: 1 }), creditRow({ titleTmdbId: 2 })]);

    const slice = await query.execute('p1', filter, '2026-12-09');

    expect(slice.hasMore).toBe(false);
    expect(slice.items).toHaveLength(2);
  });

  it('returns an empty slice for a person without credits', async () => {
    const { query } = setup([]);

    expect(await query.execute('p1', filter, '2026-12-09')).toEqual({ items: [], hasMore: false });
  });

  it('applies a single where clause and orders by the sort', async () => {
    const { query, chain } = setup([]);

    await query.execute('p1', filter, '2026-12-09');

    expect(chain.where).toHaveBeenCalledTimes(1);
    expect(chain.orderBy).toHaveBeenCalledTimes(1);
    expect(chain.orderBy.mock.calls[0]).toHaveLength(4);
  });

  it('orders the top sort by catalog presence, quality score, votes and credit key', async () => {
    const { query, chain } = setup([]);

    await query.execute('p1', { ...filter, sort: PERSON_CREDITS_SORT.TOP }, '2026-12-09');

    expect(chain.orderBy.mock.calls[0]).toHaveLength(6);
  });
});
