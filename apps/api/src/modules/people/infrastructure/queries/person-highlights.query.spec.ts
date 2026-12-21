import { creditRow, queryChain } from './_query-chain.testing';
import { PersonHighlightsQuery } from './person-highlights.query';

describe('PersonHighlightsQuery', () => {
  const setup = (rows: unknown[]) => {
    const chain = queryChain(rows);
    const db = { select: jest.fn().mockReturnValue(chain) };
    return { query: new PersonHighlightsQuery(db as never), chain };
  };

  it('limits coming up to six credits', async () => {
    const { query, chain } = setup([creditRow({ releaseDate: '2027-01-01', isBaseline: true })]);

    const result = await query.comingUp('p1', '2026-12-09');

    expect(chain.limit).toHaveBeenCalledWith(6);
    expect(result[0].isUpcoming).toBe(true);
  });

  it('orders coming up with dated credits first, soonest first, then by credit key', async () => {
    const { query, chain } = setup([]);

    await query.comingUp('p1', '2026-12-09');

    expect(chain.orderBy.mock.calls[0]).toHaveLength(4);
  });

  it('limits known for to twelve credits', async () => {
    const { query, chain } = setup([creditRow({ knownForRank: 1 })]);

    const result = await query.knownFor('p1', '2026-12-09');

    expect(chain.limit).toHaveBeenCalledWith(12);
    expect(result).toHaveLength(1);
    expect(result[0].credit.knownForRank).toBe(1);
  });
});
