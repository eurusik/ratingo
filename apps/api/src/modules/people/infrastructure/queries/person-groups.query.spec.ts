import { queryChain } from './_query-chain.testing';
import { PersonGroupsQuery } from './person-groups.query';

describe('PersonGroupsQuery', () => {
  it('maps grouped rows to canonical summaries', async () => {
    const subquery = queryChain([]);
    (subquery.as as jest.Mock).mockReturnValue({
      group: 'credit_group',
      mediaType: 'media_type',
      isUpcoming: 'is_upcoming',
    });
    const grouped = queryChain([
      { group: 'writing', total: 2, movies: 2, shows: 0, upcoming: 0 },
      { group: 'acting', total: 7, movies: 4, shows: 3, upcoming: 1 },
    ]);
    const db = { select: jest.fn().mockReturnValueOnce(subquery).mockReturnValueOnce(grouped) };

    const result = await new PersonGroupsQuery(db as never).execute('p1', '2026-12-09');

    expect(result.map((summary) => summary.group)).toEqual(['acting', 'writing']);
    expect(grouped.groupBy).toHaveBeenCalledTimes(1);
  });
});
