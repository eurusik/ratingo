import { type Credits } from '@/modules/shared/contracts';

import { type PersonStub } from '../entities/person';

interface CreditedPerson {
  tmdbId?: unknown;
  name?: unknown;
  profilePath?: unknown;
}

export function personStubsOf(
  titleCredits: readonly (Credits | null)[],
  fullCreditPeople: readonly PersonStub[],
): PersonStub[] {
  const stubsByTmdbId = new Map<number, PersonStub>();
  const members = [...titleCredits.flatMap(creditedPeopleOf), ...fullCreditPeople];
  for (const member of members) {
    const stub = toStub(member);
    if (stub === null) {
      continue;
    }
    const known = stubsByTmdbId.get(stub.tmdbId);
    stubsByTmdbId.set(stub.tmdbId, {
      tmdbId: stub.tmdbId,
      name: known?.name ?? stub.name,
      profilePath: known?.profilePath ?? stub.profilePath,
    });
  }
  return [...stubsByTmdbId.values()].sort((a, b) => a.tmdbId - b.tmdbId);
}

function creditedPeopleOf(credits: Credits | null): CreditedPerson[] {
  const cast: unknown = credits?.cast;
  const crew: unknown = credits?.crew;
  const members: unknown[] = [
    ...(Array.isArray(cast) ? (cast as unknown[]) : []),
    ...(Array.isArray(crew) ? (crew as unknown[]) : []),
  ];
  return members.filter(
    (member): member is CreditedPerson => typeof member === 'object' && member !== null,
  );
}

function toStub(member: CreditedPerson): PersonStub | null {
  const { tmdbId, name, profilePath } = member;
  if (typeof tmdbId !== 'number' || !Number.isInteger(tmdbId) || tmdbId <= 0) {
    return null;
  }
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (trimmedName === '') {
    return null;
  }
  return {
    tmdbId,
    name: trimmedName,
    profilePath: typeof profilePath === 'string' && profilePath !== '' ? profilePath : null,
  };
}
