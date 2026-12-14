import { scoreQuery, type ShownTitle, summarize, unrelatedRows } from './relevance-metrics';

const titles = (...keys: string[]): ShownTitle[] => keys.map((key) => ({ key, names: [key] }));

describe('relevance metrics', () => {
  it('scores the rank of the meant title and the expected top three', () => {
    const outcome = scoreQuery(
      { query: 'дюна', first: 'movie:1', top3: ['movie:2', 'movie:3'], group: 'same-name' },
      titles('movie:9', 'movie:1', 'movie:3', 'movie:2'),
      'дюна',
    );

    expect(outcome.rankOfFirst).toBe(2);
    expect(outcome.missingFromTop3).toEqual(['movie:2']);
  });

  it('treats a missing title as rank zero for MRR and five rows above', () => {
    const summary = summarize([
      scoreQuery({ query: 'a', first: 'movie:1', group: 'g' }, titles('movie:1'), 'a'),
      scoreQuery({ query: 'b', first: 'movie:2', group: 'g' }, titles('movie:5', 'movie:2'), 'b'),
      scoreQuery({ query: 'c', first: 'movie:3', group: 'g' }, titles('movie:5'), 'c'),
    ]);

    expect(summary).toEqual({
      cases: 3,
      top1: 1 / 3,
      top3: 2 / 3,
      mrrAt5: (1 + 0.5) / 3,
      rowsAboveTarget: (0 + 1 + 5) / 3,
      missing: 1,
      unrelatedAt5: expect.any(Number),
    });
  });
});

describe('unrelatedRows', () => {
  const shown = (entries: Array<[string, string[]]>): ShownTitle[] =>
    entries.map(([key, names]) => ({ key, names }));

  it('flags top-five rows whose visible names share no word with the query', () => {
    const rows = shown([
      ['movie:603', ['Матриця', 'The Matrix']],
      ['tv:1', ['Threat Matrix']],
      ['movie:2', ['怪盗ジョーカー']],
    ]);

    expect(unrelatedRows('the matrix', rows)).toEqual(['movie:2']);
  });

  it('accepts a shared stem, an alternative name and folded letters', () => {
    const rows = shown([
      ['movie:1', ['Гравітація', 'Gravity']],
      ['movie:2', ['Бамблбі', 'Bumblebee', 'Brighton Falls']],
    ]);

    expect(unrelatedRows('ґравіті falls', rows)).toEqual([]);
  });

  it('ignores the year typed after the title', () => {
    expect(unrelatedRows('дюна 1984', shown([['movie:841', ['Дюна']]]))).toEqual([]);
  });
});
