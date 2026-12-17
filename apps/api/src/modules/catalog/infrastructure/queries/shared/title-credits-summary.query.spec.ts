import { createDrizzleThenable } from '@/modules/catalog/infrastructure/__test__/drizzle-mock.utils';

import { TitleCreditsSummaryQuery } from './title-credits-summary.query';

const shortCredits = {
  cast: [
    { tmdbId: 1, name: 'A', character: 'X', profilePath: null, order: 0 },
    { tmdbId: 1, name: 'A', character: 'Y', profilePath: null, order: 1 },
    { tmdbId: 2, name: 'B', character: 'Z', profilePath: null, order: 2 },
  ],
  crew: [{ tmdbId: 3, name: 'C', job: 'Director', department: 'Directing', profilePath: null }],
};

function build(storedCastCount: number) {
  const people = new Map([[1, { name: 'А', profilePath: null }]]);
  const creditedPeople = { fetch: jest.fn().mockResolvedValue(people) };
  const db = { select: jest.fn(() => createDrizzleThenable([{ people: storedCastCount }])) };
  return {
    creditedPeople,
    people,
    query: new TitleCreditsSummaryQuery(db as never, creditedPeople as never),
  };
}

describe('TitleCreditsSummaryQuery', () => {
  it('counts the stored full cast and looks up the short credits in people', async () => {
    const { creditedPeople, people, query } = build(87);

    await expect(query.fetch('media-1', shortCredits)).resolves.toEqual({ people, castCount: 87 });
    expect(creditedPeople.fetch).toHaveBeenCalledWith([...shortCredits.cast, ...shortCredits.crew]);
  });

  it('counts the short cast of a title without stored credits', async () => {
    const { query } = build(0);

    await expect(query.fetch('media-1', shortCredits)).resolves.toMatchObject({ castCount: 2 });
  });

  it('counts nothing for a title without credits', async () => {
    const { query } = build(0);

    await expect(query.fetch('media-1', null)).resolves.toMatchObject({ castCount: 0 });
  });
});
