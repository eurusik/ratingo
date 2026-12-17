import * as fc from 'fast-check';

import { isPersonStub } from '../entities/person';

import {
  isUnsavedPerson,
  STUB_IDENTITY_FIELD,
  stubIdentityMismatch,
  unsavedPersonOf,
} from './credited-person.policy';

const identityArb = fc.record({
  tmdbId: fc.integer({ min: 1, max: 10_000_000 }),
  name: fc.string({ minLength: 1 }),
  profilePath: fc.option(fc.string({ minLength: 1 }), { nil: null }),
});

describe('unsavedPersonOf', () => {
  it('describes a credited person with only the name and photo of the credit', () => {
    fc.assert(
      fc.property(identityArb, (identity) => {
        const person = unsavedPersonOf(identity);
        expect(person).toMatchObject(identity);
        expect(isUnsavedPerson(person)).toBe(true);
        expect(isPersonStub(person)).toBe(true);
        expect(person.isAdult).toBe(false);
        expect(person.creditsSyncedAt).toBeNull();
        expect(person.syncRetryAt).toBeNull();
      }),
    );
  });

  it('never takes a stored person for an unsaved one', () => {
    expect(isUnsavedPerson({ id: '6ad89610-4008-41d8-a1de-d3f3b27b72ac' })).toBe(false);
  });
});

describe('stubIdentityMismatch', () => {
  const stub = { name: 'Kate Winslet', profilePath: '/kate.jpg' };

  it('matches when the credits describe the stub the same way', () => {
    expect(stubIdentityMismatch(stub, { ...stub })).toBeNull();
  });

  it.each([
    [null, STUB_IDENTITY_FIELD.MISSING],
    [{ name: 'Kate Winslett', profilePath: '/kate.jpg' }, STUB_IDENTITY_FIELD.NAME],
    [{ name: 'Kate Winslet', profilePath: null }, STUB_IDENTITY_FIELD.PROFILE_PATH],
    [{ name: 'Kate Winslet', profilePath: '/other.jpg' }, STUB_IDENTITY_FIELD.PROFILE_PATH],
  ])('names the first differing field for %p', (fromCredits, field) => {
    expect(stubIdentityMismatch(stub, fromCredits)).toBe(field);
  });

  it('is null exactly when name and photo are equal', () => {
    fc.assert(
      fc.property(identityArb, identityArb, (a, b) => {
        const same = a.name === b.name && a.profilePath === b.profilePath;
        expect(stubIdentityMismatch(a, b) === null).toBe(same);
      }),
    );
  });
});
