import * as fc from 'fast-check';

import {
  CREDITED_PERSON_FIELD,
  firstCreditedPersonMismatch,
  idsNeedingCreditPhoto,
  resolveCreditedPerson,
  rowlessPeople,
  type StoredCreditedPerson,
  withoutStubRows,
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

describe('empty values in short credits', () => {
  it('treats an empty photo as no photo, so another credit can lend one', () => {
    const members = [{ tmdbId: 9, name: 'Ann', profilePath: '' }];

    expect(idsNeedingCreditPhoto(members, new Map())).toEqual([9]);
    expect(resolveCreditedPerson(members[0], undefined).profilePath).toBeNull();
  });

  it('never names a person with a blank short credit name', () => {
    const people = rowlessPeople(
      [{ tmdbId: 9, name: '  ', profilePath: null }],
      new Map(),
      new Map(),
    );

    expect(resolveCreditedPerson({ name: 'Row Name', profilePath: null }, people.get(9)).name).toBe(
      'Row Name',
    );
  });
});

describe('idsNeedingCreditPhoto', () => {
  it('asks only for people without a row whose credits here all lack a photo', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { maxLength: 30 }), storedPeopleArb, (members, stored) => {
        const ids = idsNeedingCreditPhoto(members, stored);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) {
          expect(stored.has(id)).toBe(false);
          expect(members.filter((m) => m.tmdbId === id).every((m) => m.profilePath === null)).toBe(
            true,
          );
        }
      }),
    );
  });
});

describe('rowlessPeople', () => {
  it("names a person without a row as this title's short credit does, as the stub did", () => {
    const people = rowlessPeople(
      [{ tmdbId: 7, name: 'Kriti Sanon', profilePath: null }],
      new Map(),
      new Map(),
    );

    expect(
      resolveCreditedPerson({ name: 'कृति सैनॉन', profilePath: '/row.jpg' }, people.get(7)),
    ).toEqual({ name: 'Kriti Sanon', profilePath: '/row.jpg', isStub: true });
  });

  it('borrows a photo only for people without a row and without any photo here', () => {
    const people = rowlessPeople(
      [{ tmdbId: 8, name: 'Short', profilePath: null }],
      new Map([[9, { name: 'Synced', profilePath: null, isStub: false }]]),
      new Map([
        [8, '/borrowed.jpg'],
        [9, '/ignored.jpg'],
      ]),
    );

    expect(people.get(8)).toEqual({ name: 'Short', profilePath: '/borrowed.jpg', isStub: true });
    expect(people.get(9)).toEqual({ name: 'Synced', profilePath: null, isStub: false });
  });

  it('never changes a stored person', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { maxLength: 20 }), storedPeopleArb, (preferred, stored) => {
        const people = rowlessPeople(preferred, stored, new Map());
        for (const [tmdbId, person] of stored) {
          expect(people.get(tmdbId)).toBe(person);
        }
      }),
    );
  });
});

describe('withoutStubRows', () => {
  it('keeps exactly the synced people', () => {
    fc.assert(
      fc.property(storedPeopleArb, (stored) => {
        const kept = withoutStubRows(stored);
        expect([...kept.values()].every((person) => !person.isStub)).toBe(true);
        expect(kept.size).toBe([...stored.values()].filter((person) => !person.isStub).length);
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
