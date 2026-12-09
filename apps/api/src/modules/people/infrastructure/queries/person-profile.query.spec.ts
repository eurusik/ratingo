import { queryChain } from './_query-chain.testing';
import { PersonProfileQuery } from './person-profile.query';

describe('PersonProfileQuery', () => {
  const setup = (rows: unknown[]) => {
    const chain = queryChain(rows);
    return new PersonProfileQuery({ select: jest.fn().mockReturnValue(chain) } as never);
  };

  it('returns null for an unknown tmdb id', async () => {
    expect(await setup([]).execute(1)).toBeNull();
  });

  it('maps the stored row', async () => {
    const person = await setup([
      {
        id: 'p1',
        tmdbId: 287,
        name: 'Brad Pitt',
        alsoKnownAs: null,
        externalIds: null,
      },
    ]).execute(287);

    expect(person).toMatchObject({ id: 'p1', tmdbId: 287, name: 'Brad Pitt', alsoKnownAs: [] });
  });
});
