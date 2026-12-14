import { scoreQuery, summarize } from './relevance-metrics';

describe('relevance metrics', () => {
  it('scores the rank of the meant title and the expected top three', () => {
    const outcome = scoreQuery(
      { query: 'дюна', first: 'movie:1', top3: ['movie:2', 'movie:3'], group: 'same-name' },
      ['movie:9', 'movie:1', 'movie:3', 'movie:2'],
    );

    expect(outcome.rankOfFirst).toBe(2);
    expect(outcome.missingFromTop3).toEqual(['movie:2']);
  });

  it('treats a missing title as rank zero for MRR and five rows above', () => {
    const summary = summarize([
      scoreQuery({ query: 'a', first: 'movie:1', group: 'g' }, ['movie:1']),
      scoreQuery({ query: 'b', first: 'movie:2', group: 'g' }, ['movie:5', 'movie:2']),
      scoreQuery({ query: 'c', first: 'movie:3', group: 'g' }, ['movie:5']),
    ]);

    expect(summary).toEqual({
      cases: 3,
      top1: 1 / 3,
      top3: 2 / 3,
      mrrAt5: (1 + 0.5) / 3,
      rowsAboveTarget: (0 + 1 + 5) / 3,
      missing: 1,
    });
  });
});
