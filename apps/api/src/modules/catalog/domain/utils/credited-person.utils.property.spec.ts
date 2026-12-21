import * as fc from 'fast-check';

import {
  CREDITED_PERSON_FIELD,
  firstCreditedPersonMismatch,
  idsWithoutRow,
  resolveCreditedPerson,
  type StoredCreditedPerson,
  stubIdsOf,
  withIdentities,
  withoutStubsDescribedBy,
} from './credited-person.utils';

const photoArb = fc.option(fc.constantFrom('/a.jpg', '/b.jpg'), { nil: null });
const memberArb = fc.record({
  tmdbId: fc.integer({ min: 1, max: 20 }),
  name: fc.constantFrom('Ann', 'Bob'),
  profilePath: photoArb,
});
const storedArb: fc.Arbitrary<StoredCreditedPerson> = fc.record({
  name: fc.option(fc.constantFrom('Ann', 'Bob', 'Cid'), { nil: null }),
  profilePath: photoArb,
  isStub: fc.boolean(),
});
const storedPeopleArb = fc
  .array(fc.tuple(fc.integer({ min: 1, max: 20 }), storedArb), { maxLength: 20 })
  .map((entries) => new Map(entries));

describe('resolveCreditedPerson', () => {
  const credited = { name: 'From credit', profilePath: '/credit.jpg' };

  it('describes a person without a row by the credit, as a stub', () => {
    expect(resolveCreditedPerson(credited, undefined)).toEqual({ ...credited, isStub: true });
  });

  it('prefers the stored name and photo of a synced person', () => {
    expect(
      resolveCreditedPerson(credited, {
        name: 'Stored',
        profilePath: '/stored.jpg',
        isStub: false,
      }),
    ).toEqual({ name: 'Stored', profilePath: '/stored.jpg', isStub: false });
  });

  it('keeps the credit photo when the stored person has none', () => {
    expect(
      resolveCreditedPerson(credited, { name: 'Stored', profilePath: null, isStub: false })
        .profilePath,
    ).toBe('/credit.jpg');
  });

  it('takes only a photo from another credit, keeping the name of this one', () => {
    expect(
      resolveCreditedPerson(
        { name: 'From credit', profilePath: null },
        { name: null, profilePath: '/other.jpg', isStub: true },
      ),
    ).toEqual({ name: 'From credit', profilePath: '/other.jpg', isStub: true });
  });
});

const identitiesArb = fc
  .array(
    fc.tuple(
      fc.integer({ min: 1, max: 20 }),
      fc.record({
        name: fc.option(fc.constantFrom('Ann', 'Bob', 'Cid'), { nil: null }),
        profilePath: photoArb,
      }),
    ),
    { maxLength: 20 },
  )
  .map((entries) => new Map(entries));

describe('empty photos in short credits', () => {
  it('treats an empty photo as no photo', () => {
    expect(
      resolveCreditedPerson({ name: 'Ann', profilePath: '' }, undefined).profilePath,
    ).toBeNull();
  });
});

describe('idsWithoutRow', () => {
  it('lists each member without a stored row once', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { maxLength: 30 }), storedPeopleArb, (members, stored) => {
        const ids = idsWithoutRow(members, stored);
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(ids)).toEqual(
          new Set(members.map((member) => member.tmdbId).filter((id) => !stored.has(id))),
        );
      }),
    );
  });
});

describe('withIdentities', () => {
  it('describes a person without a row as their stub would, not as this credit does', () => {
    const people = withIdentities(
      new Map(),
      new Map([[1065, { name: 'Томас Ф. Вілсон', profilePath: '/row.jpg' }]]),
    );

    expect(
      resolveCreditedPerson({ name: 'Thomas F. Wilson', profilePath: null }, people.get(1065)),
    ).toEqual({ name: 'Томас Ф. Вілсон', profilePath: '/row.jpg', isStub: true });
  });

  it('falls back to this credit when the identity has no name or photo', () => {
    const people = withIdentities(new Map(), new Map([[9, { name: null, profilePath: null }]]));

    expect(resolveCreditedPerson({ name: 'Ann', profilePath: '/a.jpg' }, people.get(9))).toEqual({
      name: 'Ann',
      profilePath: '/a.jpg',
      isStub: true,
    });
  });

  it('never changes a stored person', () => {
    fc.assert(
      fc.property(storedPeopleArb, identitiesArb, (stored, identities) => {
        const people = withIdentities(stored, identities);
        for (const [tmdbId, person] of stored) {
          expect(people.get(tmdbId)).toBe(person);
        }
      }),
    );
  });
});

describe('withoutStubsDescribedBy', () => {
  it('drops only stubs whose name and photo equal their identity, as the cleanup does', () => {
    fc.assert(
      fc.property(storedPeopleArb, identitiesArb, (stored, identities) => {
        const kept = withoutStubsDescribedBy(stored, identities);
        for (const [tmdbId, person] of stored) {
          const identity = identities.get(tmdbId);
          const deletable =
            person.isStub &&
            identity?.name === person.name &&
            identity.profilePath === person.profilePath;
          expect(kept.has(tmdbId)).toBe(!deletable);
        }
      }),
    );
  });

  it('serves every member the same once those stubs are replaced by their identities', () => {
    fc.assert(
      fc.property(
        fc.array(memberArb, { maxLength: 30 }),
        storedPeopleArb,
        identitiesArb,
        (members, stored, identities) => {
          const served = withIdentities(stored, identities);
          const afterCleanup = withIdentities(
            withoutStubsDescribedBy(stored, identities),
            identities,
          );
          expect(firstCreditedPersonMismatch(members, served, afterCleanup)).toBeNull();
        },
      ),
    );
  });
});

describe('stubIdsOf', () => {
  it('lists exactly the stub rows', () => {
    fc.assert(
      fc.property(storedPeopleArb, (stored) => {
        expect(new Set(stubIdsOf(stored))).toEqual(
          new Set([...stored].filter(([, person]) => person.isStub).map(([id]) => id)),
        );
      }),
    );
  });
});

describe('firstCreditedPersonMismatch', () => {
  it('finds nothing when both maps are the same', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { maxLength: 30 }), storedPeopleArb, (members, stored) => {
        expect(firstCreditedPersonMismatch(members, stored, new Map(stored))).toBeNull();
      }),
    );
  });

  it('names the first member and field that differ', () => {
    const members = [
      { tmdbId: 1, name: 'Ann', profilePath: '/a.jpg' },
      { tmdbId: 2, name: 'Bob', profilePath: null },
    ];
    const withStubs = new Map([[2, { name: 'Bobby', profilePath: null, isStub: true }]]);

    expect(firstCreditedPersonMismatch(members, withStubs, new Map())).toEqual({
      tmdbId: 2,
      field: CREDITED_PERSON_FIELD.NAME,
    });
  });

  it('sees no change for a stub that only repeats its credit', () => {
    const members = [{ tmdbId: 3, name: 'Cid', profilePath: '/c.jpg' }];
    const withStubs = new Map([[3, { name: 'Cid', profilePath: '/c.jpg', isStub: true }]]);

    expect(firstCreditedPersonMismatch(members, withStubs, new Map())).toBeNull();
  });
});
