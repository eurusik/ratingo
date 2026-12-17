import { type PersonCredit } from '../entities/person-credit';
import { type PersonDocument, type PersonDocumentProfile } from '../entities/person-document';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

import { diffPersonCredits, type PersonCreditDiff } from './person-credit-diff.policy';

export function personDocumentProfileOf(person: PersonDocumentProfile): PersonDocumentProfile {
  return {
    biography: person.biography,
    biographyLanguage: person.biographyLanguage,
    biographySource: person.biographySource,
    biographySourceUrl: person.biographySourceUrl,
    alsoKnownAs: [...person.alsoKnownAs],
    knownForDepartment: person.knownForDepartment,
    birthday: person.birthday,
    deathday: person.deathday,
    placeOfBirth: person.placeOfBirth,
  };
}

export function applyPersonCreditDiff(
  stored: readonly PersonCredit[],
  diff: PersonCreditDiff,
  insertsAreBaseline: boolean,
): PersonCredit[] {
  const byKey = new Map(stored.map((credit) => [personCreditKeyOf(credit), credit]));
  for (const key of diff.deletes) {
    byKey.delete(personCreditKeyOf(key));
  }
  for (const credit of diff.updates) {
    byKey.set(personCreditKeyOf(credit), credit);
  }
  for (const credit of diff.inserts) {
    const key = personCreditKeyOf(credit);
    if (!byKey.has(key)) {
      byKey.set(key, { ...credit, isBaseline: insertsAreBaseline || credit.isBaseline });
    }
  }
  return [...byKey.values()].sort(comparePersonCreditKeys);
}

export function buildPersonDocument(
  profile: PersonDocumentProfile,
  previous: PersonDocument | null,
  freshCredits: readonly PersonCredit[],
): PersonDocument {
  const storedCredits = previous?.credits ?? [];
  const diff = diffPersonCredits(storedCredits, freshCredits);
  return {
    profile,
    credits: applyPersonCreditDiff(storedCredits, diff, previous === null),
  };
}

export function personDocumentOf(
  profile: PersonDocumentProfile,
  credits: readonly PersonCredit[],
): PersonDocument {
  return { profile, credits: [...credits].sort(comparePersonCreditKeys) };
}
