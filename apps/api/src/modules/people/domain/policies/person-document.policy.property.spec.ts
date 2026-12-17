import * as fc from 'fast-check';

import { PERSON_DOCUMENT_SCHEMA_VERSION } from '../constants/person-document.constants';
import { type PersonDocument, type PersonDocumentProfile } from '../entities/person-document';
import { uniquePersonCreditsArb } from '../testing/person-credit-arbitraries.testing';
import { personCreditKeyOf } from '../utils/person-credit-key';

import { diffPersonCredits } from './person-credit-diff.policy';
import {
  applyPersonCreditDiff,
  buildPersonDocument,
  personDocumentOf,
} from './person-document.policy';
import { readPersonDocument } from './person-document.reader';

const profileArb: fc.Arbitrary<PersonDocumentProfile> = fc.record({
  biography: fc.option(fc.string({ maxLength: 40 }), { nil: null }),
  biographyLanguage: fc.option(fc.constantFrom('uk', 'en'), { nil: null }),
  biographySource: fc.option(fc.constantFrom('tmdb' as const, 'wikipedia' as const), {
    nil: null,
  }),
  biographySourceUrl: fc.option(fc.webUrl(), { nil: null }),
  alsoKnownAs: fc.array(fc.string({ maxLength: 10 }), { maxLength: 3 }),
  knownForDepartment: fc.option(fc.constantFrom('Acting', 'Directing'), { nil: null }),
  birthday: fc.option(fc.constantFrom('1970-01-01', '1999-12-31'), { nil: null }),
  deathday: fc.option(fc.constant('2020-02-02'), { nil: null }),
  placeOfBirth: fc.option(fc.string({ maxLength: 10 }), { nil: null }),
});

const EMPTY_PROFILE: PersonDocumentProfile = {
  biography: null,
  biographyLanguage: null,
  biographySource: null,
  biographySourceUrl: null,
  alsoKnownAs: [],
  knownForDepartment: null,
  birthday: null,
  deathday: null,
  placeOfBirth: null,
};

const keysOf = (document: PersonDocument): string[] =>
  document.credits.map(personCreditKeyOf).sort();

describe('person document policy (properties)', () => {
  it('keeps exactly the keys of the fresh credits', () => {
    fc.assert(
      fc.property(
        profileArb,
        uniquePersonCreditsArb(30),
        uniquePersonCreditsArb(30),
        (profile, stored, fresh) => {
          const previous = personDocumentOf(profile, stored);
          const next = buildPersonDocument(profile, previous, fresh);
          expect(keysOf(next)).toEqual(fresh.map(personCreditKeyOf).sort());
        },
      ),
    );
  });

  it('changes the same credits as the row diff applies to rows', () => {
    fc.assert(
      fc.property(
        uniquePersonCreditsArb(30),
        uniquePersonCreditsArb(30),
        fc.boolean(),
        (stored, fresh, isBaseline) => {
          const diff = diffPersonCredits(stored, fresh);
          const applied = applyPersonCreditDiff(stored, diff, isBaseline);
          const byKey = new Map(applied.map((credit) => [personCreditKeyOf(credit), credit]));
          for (const credit of diff.updates) {
            expect(byKey.get(personCreditKeyOf(credit))).toEqual(credit);
          }
          for (const credit of diff.inserts) {
            expect(byKey.get(personCreditKeyOf(credit))?.isBaseline).toBe(
              isBaseline || credit.isBaseline,
            );
          }
          const changed = new Set([...diff.updates, ...diff.inserts].map(personCreditKeyOf));
          const untouched = stored.filter((credit) => {
            const key = personCreditKeyOf(credit);
            return !changed.has(key) && byKey.has(key);
          });
          expect(untouched.map((credit) => byKey.get(personCreditKeyOf(credit)))).toEqual(
            untouched,
          );
        },
      ),
    );
  });

  it('reaches a fixed point: the same TMDB answer twice rewrites nothing', () => {
    fc.assert(
      fc.property(
        profileArb,
        fc.option(uniquePersonCreditsArb(30), { nil: null }),
        uniquePersonCreditsArb(30),
        (profile, stored, fresh) => {
          const previous = stored === null ? null : personDocumentOf(profile, stored);
          const once = buildPersonDocument(profile, previous, fresh);
          const twice = buildPersonDocument(profile, once, fresh);
          expect(twice).toEqual(once);
        },
      ),
    );
  });

  it('marks every credit of a first document as baseline', () => {
    fc.assert(
      fc.property(profileArb, uniquePersonCreditsArb(30), (profile, fresh) => {
        const first = buildPersonDocument(profile, null, fresh);
        expect(first.credits.every((credit) => credit.isBaseline)).toBe(true);
      }),
    );
  });

  it('reads back what it wrote through JSON', () => {
    fc.assert(
      fc.property(profileArb, uniquePersonCreditsArb(30), (profile, credits) => {
        const document = personDocumentOf(profile, credits);
        const body: unknown = JSON.parse(JSON.stringify(document));
        expect(readPersonDocument(PERSON_DOCUMENT_SCHEMA_VERSION, body)).toEqual(document);
      }),
    );
  });

  it('treats another schema version or a wrong shape as a miss', () => {
    fc.assert(
      fc.property(
        profileArb,
        uniquePersonCreditsArb(5),
        fc.integer(),
        (profile, credits, version) => {
          fc.pre(version !== PERSON_DOCUMENT_SCHEMA_VERSION);
          const document = personDocumentOf(profile, credits);
          expect(readPersonDocument(version, document)).toBeNull();
        },
      ),
    );
    expect(readPersonDocument(PERSON_DOCUMENT_SCHEMA_VERSION, null)).toBeNull();
    expect(
      readPersonDocument(PERSON_DOCUMENT_SCHEMA_VERSION, { profile: {}, credits: [] }),
    ).toBeNull();
    expect(
      readPersonDocument(PERSON_DOCUMENT_SCHEMA_VERSION, {
        profile: EMPTY_PROFILE,
        credits: [{ mediaType: 'book', titleTmdbId: 1 }],
      }),
    ).toBeNull();
  });
});
