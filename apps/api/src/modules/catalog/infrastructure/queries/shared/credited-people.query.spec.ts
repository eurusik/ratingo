import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { createDrizzleThenable } from '@/modules/catalog/infrastructure/__test__/drizzle-mock.utils';

import { type CreditedPeopleStubShadow } from './credited-people-stub.shadow';
import { CreditedPeopleQuery } from './credited-people.query';

const dialect = new PgDialect();

type IdentityRow = { tmdb_id: number; name: string | null; profile_path: string | null };

function build(peopleRows: unknown[], identityRows: IdentityRow[] = []) {
  const select = jest.fn(() => createDrizzleThenable(peopleRows));
  const execute = jest.fn((query: SQL) => {
    const ids = dialect.sqlToQuery(query).params as number[];
    return Promise.resolve(identityRows.filter((row) => ids.includes(row.tmdb_id)));
  });
  const shadow = { compareInBackground: jest.fn() };
  const query = new CreditedPeopleQuery(
    { select, execute } as never,
    shadow as unknown as CreditedPeopleStubShadow,
  );
  return { query, select, execute, shadow };
}

describe('CreditedPeopleQuery', () => {
  it('reads nothing for no members', async () => {
    const { query, select } = build([]);

    await expect(query.fetch([])).resolves.toEqual(new Map());
    expect(select).not.toHaveBeenCalled();
  });

  it('keeps stored people, stubs included, and looks up no identity for them', async () => {
    const stored = { tmdbId: 1, name: 'Stored', profilePath: '/s.jpg', isStub: true };
    const { query, execute } = build([stored]);

    const people = await query.fetch([{ tmdbId: 1, name: 'Credit', profilePath: null }]);

    expect(people.get(1)).toEqual({ name: 'Stored', profilePath: '/s.jpg', isStub: true });
    expect(execute).not.toHaveBeenCalled();
  });

  it('describes a person without a row by their identity across all their titles', async () => {
    const { query, execute } = build(
      [],
      [{ tmdb_id: 2, name: 'Томас Ф. Вілсон', profile_path: '/other.jpg' }],
    );

    const people = await query.fetch([
      { tmdbId: 2, name: 'Thomas F. Wilson', profilePath: null },
      { tmdbId: 2, name: 'Thomas F. Wilson', profilePath: null },
    ]);

    expect(people.get(2)).toEqual({
      name: 'Томас Ф. Вілсон',
      profilePath: '/other.jpg',
      isStub: true,
    });
    expect(dialect.sqlToQuery(execute.mock.calls[0][0]).params[0]).toBe(2);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('hands the shadow a build without the stubs the cleanup would delete', async () => {
    const deletable = { tmdbId: 4, name: 'Same', profilePath: null, isStub: true };
    const kept = { tmdbId: 6, name: 'Old Name', profilePath: null, isStub: true };
    const synced = { tmdbId: 5, name: 'Synced', profilePath: null, isStub: false };
    const { query, shadow } = build(
      [deletable, kept, synced],
      [
        { tmdb_id: 4, name: 'Same', profile_path: null },
        { tmdb_id: 6, name: 'New Name', profile_path: null },
      ],
    );
    const members = [4, 5, 6].map((tmdbId) => ({ tmdbId, name: 'Credit', profilePath: null }));

    const people = await query.fetch(members);
    const [shadowMembers, served, withoutStubs] = shadow.compareInBackground.mock.calls[0];

    expect(shadowMembers).toBe(members);
    expect(served).toBe(people);
    await expect(withoutStubs()).resolves.toEqual(
      new Map([
        [6, { name: 'Old Name', profilePath: null, isStub: true }],
        [5, { name: 'Synced', profilePath: null, isStub: false }],
        [4, { name: 'Same', profilePath: null, isStub: true }],
      ]),
    );
  });
});
