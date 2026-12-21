import { CreditedPersonResolver } from './credited-person.resolver';

const identity = { tmdbId: 7, name: 'Kate Winslet', profilePath: '/kate.jpg' };

describe('CreditedPersonResolver', () => {
  const setup = (row: unknown, credited: typeof identity | null) => {
    const people = {
      findByTmdbId: jest.fn().mockResolvedValue(row),
      upsertStubs: jest.fn().mockResolvedValue(undefined),
    };
    const titleCredits = { findCreditedIdentity: jest.fn().mockResolvedValue(credited) };
    return { people, resolver: new CreditedPersonResolver(people, titleCredits) };
  };

  it('describes a person without a row by the credits', async () => {
    const { resolver } = setup(null, identity);

    await expect(resolver.findIdentityWithoutRow(7)).resolves.toBe(identity);
  });

  it('gives no identity to a person who has a row, an adult one included', async () => {
    const { resolver } = setup({ tmdbId: 7, isAdult: true }, identity);

    await expect(resolver.findIdentityWithoutRow(7)).resolves.toBeNull();
  });

  it('stores the identity as a row when the person is credited', async () => {
    const { resolver, people } = setup(null, identity);

    await expect(resolver.storeIdentityRow(7)).resolves.toBe(true);
    expect(people.upsertStubs).toHaveBeenCalledWith([identity]);
  });

  it('stores nothing for a person nobody is credited as', async () => {
    const { resolver, people } = setup(null, null);

    await expect(resolver.storeIdentityRow(7)).resolves.toBe(false);
    expect(people.upsertStubs).not.toHaveBeenCalled();
  });
});
