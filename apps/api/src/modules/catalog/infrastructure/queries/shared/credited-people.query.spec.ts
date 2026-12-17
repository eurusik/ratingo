import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { createDrizzleThenable } from '@/modules/catalog/infrastructure/__test__/drizzle-mock.utils';

import { type CreditedPeopleStubShadow } from './credited-people-stub.shadow';
import { CreditedPeopleQuery } from './credited-people.query';

const dialect = new PgDialect();

function build(peopleRows: unknown[], creditPhotos: unknown[] = []) {
  const select = jest.fn(() => createDrizzleThenable(peopleRows));
  const selectDistinctOn = jest.fn(() => createDrizzleThenable(creditPhotos));
  const shadow = { compareInBackground: jest.fn() };
  const query = new CreditedPeopleQuery(
    { select, selectDistinctOn } as never,
    shadow as unknown as CreditedPeopleStubShadow,
  );
  return { query, select, selectDistinctOn, shadow };
}

describe('CreditedPeopleQuery', () => {
  it('reads nothing for no members', async () => {
    const { query, select } = build([]);

    await expect(query.fetch([])).resolves.toEqual(new Map());
    expect(select).not.toHaveBeenCalled();
  });

  it('keeps stored people, stubs included, as they are', async () => {
    const stored = { tmdbId: 1, name: 'Stored', profilePath: '/s.jpg', isStub: true };
    const { query, selectDistinctOn } = build([stored]);

    const people = await query.fetch([{ tmdbId: 1, name: 'Credit', profilePath: null }]);

    expect(people.get(1)).toEqual({ name: 'Stored', profilePath: '/s.jpg', isStub: true });
    expect(selectDistinctOn).not.toHaveBeenCalled();
  });

  it('borrows a photo from another credit for a person with no row and no photo here', async () => {
    const { query, selectDistinctOn } = build([], [{ tmdbId: 2, profilePath: '/other.jpg' }]);

    const people = await query.fetch([
      { tmdbId: 2, name: 'No Row', profilePath: null },
      { tmdbId: 3, name: 'Has Photo', profilePath: '/three.jpg' },
    ]);

    expect(people.get(2)).toEqual({ name: null, profilePath: '/other.jpg', isStub: true });
    expect(people.has(3)).toBe(false);
    expect(selectDistinctOn).toHaveBeenCalledTimes(1);
  });

  it('hands the shadow the people as served and a way to build them without stub rows', async () => {
    const stub = { tmdbId: 4, name: 'Stub', profilePath: null, isStub: true };
    const synced = { tmdbId: 5, name: 'Synced', profilePath: null, isStub: false };
    const { query, shadow, selectDistinctOn } = build(
      [stub, synced],
      [{ tmdbId: 4, profilePath: '/four.jpg' }],
    );
    const members = [
      { tmdbId: 4, name: 'Stub', profilePath: null },
      { tmdbId: 5, name: 'Synced', profilePath: null },
    ];

    const people = await query.fetch(members);
    const [shadowMembers, served, withoutStubs] = shadow.compareInBackground.mock.calls[0];

    expect(shadowMembers).toBe(members);
    expect(served).toBe(people);
    await expect(withoutStubs()).resolves.toEqual(
      new Map([
        [5, { name: 'Synced', profilePath: null, isStub: false }],
        [4, { name: null, profilePath: '/four.jpg', isStub: true }],
      ]),
    );
    const photoQuery = selectDistinctOn.mock.results[0].value as { where: jest.Mock };
    expect(dialect.sqlToQuery(photoQuery.where.mock.calls[0][0] as SQL).params).toEqual([4]);
  });
});
