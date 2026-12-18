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

export interface CreditedPersonIdentity {
  name: string | null;
  profilePath: string | null;
}

export type CreditedPersonIdentities = ReadonlyMap<number, CreditedPersonIdentity>;

export function idsWithoutRow(
  members: readonly CreditedIdentity[],
  stored: StoredPeople,
): number[] {
  return [...new Set(members.map((member) => member.tmdbId))].filter(
    (tmdbId) => !stored.has(tmdbId),
  );
}

export function stubIdsOf(stored: StoredPeople): number[] {
  return [...stored].filter(([, person]) => person.isStub).map(([tmdbId]) => tmdbId);
}

export function withIdentities(
  stored: StoredPeople,
  identities: CreditedPersonIdentities,
): Map<number, StoredCreditedPerson> {
  const people = new Map(stored);
  for (const [tmdbId, identity] of identities) {
    if (!people.has(tmdbId)) {
      people.set(tmdbId, { ...identity, isStub: true });
    }
  }
  return people;
}

export function withoutStubsDescribedBy(
  stored: StoredPeople,
  identities: CreditedPersonIdentities,
): Map<number, StoredCreditedPerson> {
  return new Map(
    [...stored].filter(([tmdbId, person]) => !isDescribedBy(person, identities.get(tmdbId))),
  );
}

function isDescribedBy(
  person: StoredCreditedPerson,
  identity: CreditedPersonIdentity | undefined,
): boolean {
  return (
    person.isStub && person.name === identity?.name && person.profilePath === identity.profilePath
  );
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
