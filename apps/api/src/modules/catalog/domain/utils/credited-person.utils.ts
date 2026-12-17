export interface CreditedIdentity {
  tmdbId: number;
  name: string;
  profilePath: string | null;
}

export interface StoredCreditedPerson {
  name: string | null;
  profilePath: string | null;
  isStub: boolean;
}

export type StoredPeople = ReadonlyMap<number, StoredCreditedPerson>;

export interface ResolvedCreditedPerson {
  name: string;
  profilePath: string | null;
  isStub: boolean;
}

export const CREDITED_PERSON_FIELD = {
  NAME: 'name',
  PROFILE_PATH: 'profile_path',
  IS_STUB: 'is_stub',
} as const;

type CreditedPersonField = (typeof CREDITED_PERSON_FIELD)[keyof typeof CREDITED_PERSON_FIELD];

export interface CreditedPersonMismatch {
  tmdbId: number;
  field: CreditedPersonField;
}

export function resolveCreditedPerson(
  credited: Omit<CreditedIdentity, 'tmdbId'>,
  stored: StoredCreditedPerson | undefined,
): ResolvedCreditedPerson {
  return {
    name: stored?.name ?? credited.name,
    profilePath: stored?.profilePath ?? photoOf(credited),
    isStub: stored?.isStub ?? true,
  };
}

function photoOf(credited: Pick<CreditedIdentity, 'profilePath'>): string | null {
  return credited.profilePath || null;
}

export function idsNeedingCreditPhoto(
  members: readonly CreditedIdentity[],
  stored: StoredPeople,
): number[] {
  const withPhoto = new Set(
    members.filter((member) => photoOf(member) !== null).map((member) => member.tmdbId),
  );
  return [...new Set(members.map((member) => member.tmdbId))].filter(
    (tmdbId) => !stored.has(tmdbId) && !withPhoto.has(tmdbId),
  );
}

export function rowlessPeople(
  namesFrom: readonly CreditedIdentity[],
  stored: StoredPeople,
  borrowedPhotos: ReadonlyMap<number, string>,
): Map<number, StoredCreditedPerson> {
  const people = new Map(stored);
  for (const [tmdbId, profilePath] of borrowedPhotos) {
    if (!people.has(tmdbId)) {
      people.set(tmdbId, { name: null, profilePath, isStub: true });
    }
  }
  for (const credit of namesFrom) {
    const borrowed = people.get(credit.tmdbId);
    const alreadyNamed = stored.has(credit.tmdbId) || (borrowed?.name ?? null) !== null;
    if (!alreadyNamed) {
      people.set(credit.tmdbId, {
        name: credit.name.trim() || null,
        profilePath: photoOf(credit) ?? borrowed?.profilePath ?? null,
        isStub: true,
      });
    }
  }
  return people;
}

export function withoutStubRows(stored: StoredPeople): Map<number, StoredCreditedPerson> {
  return new Map([...stored].filter(([, person]) => !person.isStub));
}

export function firstCreditedPersonMismatch(
  members: readonly CreditedIdentity[],
  expected: StoredPeople,
  actual: StoredPeople,
): CreditedPersonMismatch | null {
  for (const member of members) {
    const field = differingField(
      resolveCreditedPerson(member, expected.get(member.tmdbId)),
      resolveCreditedPerson(member, actual.get(member.tmdbId)),
    );
    if (field !== null) {
      return { tmdbId: member.tmdbId, field };
    }
  }
  return null;
}

function differingField(
  expected: ResolvedCreditedPerson,
  actual: ResolvedCreditedPerson,
): CreditedPersonField | null {
  if (expected.name !== actual.name) {
    return CREDITED_PERSON_FIELD.NAME;
  }
  if (expected.profilePath !== actual.profilePath) {
    return CREDITED_PERSON_FIELD.PROFILE_PATH;
  }
  return expected.isStub === actual.isStub ? null : CREDITED_PERSON_FIELD.IS_STUB;
}
