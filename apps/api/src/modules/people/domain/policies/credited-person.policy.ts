import { type Person, type PersonStub } from '../entities/person';

const UNSAVED_PERSON_ID = '';

export function unsavedPersonOf(identity: PersonStub): Person {
  return {
    id: UNSAVED_PERSON_ID,
    tmdbId: identity.tmdbId,
    imdbId: null,
    name: identity.name,
    alsoKnownAs: [],
    profilePath: identity.profilePath,
    knownForDepartment: null,
    biography: null,
    biographyLanguage: null,
    biographySource: null,
    biographySourceUrl: null,
    birthday: null,
    deathday: null,
    placeOfBirth: null,
    gender: null,
    popularity: null,
    isAdult: false,
    externalIds: {},
    detailsSyncedAt: null,
    creditsSyncedAt: null,
    baselineAt: null,
    tmdbGoneAt: null,
    syncRetryAt: null,
  };
}

export function isUnsavedPerson(person: Pick<Person, 'id'>): boolean {
  return person.id === UNSAVED_PERSON_ID;
}

export const STUB_IDENTITY_FIELD = {
  MISSING: 'missing',
  NAME: 'name',
  PROFILE_PATH: 'profile_path',
} as const;

export type StubIdentityField = (typeof STUB_IDENTITY_FIELD)[keyof typeof STUB_IDENTITY_FIELD];

export function stubIdentityMismatch(
  stub: Pick<PersonStub, 'name' | 'profilePath'>,
  fromCredits: Pick<PersonStub, 'name' | 'profilePath'> | null,
): StubIdentityField | null {
  if (fromCredits === null) {
    return STUB_IDENTITY_FIELD.MISSING;
  }
  if (stub.name !== fromCredits.name) {
    return STUB_IDENTITY_FIELD.NAME;
  }
  return stub.profilePath === fromCredits.profilePath ? null : STUB_IDENTITY_FIELD.PROFILE_PATH;
}
