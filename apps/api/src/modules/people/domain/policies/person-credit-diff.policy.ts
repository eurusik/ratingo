import { type PersonCredit } from '../entities/person-credit';
import {
  comparePersonCreditKeys,
  personCreditKeyOf,
  type PersonCreditKey,
} from '../utils/person-credit-key';

type ComparedField = Exclude<keyof PersonCredit, 'isBaseline'>;

const COMPARED_FIELDS: Readonly<Record<ComparedField, true>> = {
  mediaType: true,
  titleTmdbId: true,
  creditGroups: true,
  jobs: true,
  character: true,
  title: true,
  originalTitle: true,
  posterPath: true,
  releaseDate: true,
  episodeCount: true,
  billingOrder: true,
  genreIds: true,
  voteCount: true,
  voteAverage: true,
  popularity: true,
  knownForRank: true,
};

const COMPARED_FIELD_NAMES = Object.keys(COMPARED_FIELDS) as ComparedField[];

export interface PersonCreditDiff {
  inserts: PersonCredit[];
  updates: PersonCredit[];
  deletes: PersonCreditKey[];
}

export function diffPersonCredits(
  stored: readonly PersonCredit[],
  fresh: readonly PersonCredit[],
): PersonCreditDiff {
  const storedByKey = new Map(stored.map((credit) => [personCreditKeyOf(credit), credit]));
  const freshByKey = new Map(fresh.map((credit) => [personCreditKeyOf(credit), credit]));
  const inserts: PersonCredit[] = [];
  const updates: PersonCredit[] = [];

  for (const [key, freshCredit] of freshByKey) {
    const storedCredit = storedByKey.get(key);
    if (storedCredit === undefined) {
      inserts.push(freshCredit);
    } else if (hasStoredFieldChanged(storedCredit, freshCredit)) {
      updates.push({ ...freshCredit, isBaseline: storedCredit.isBaseline });
    }
  }
  const deletes = [...storedByKey.entries()]
    .filter(([key]) => !freshByKey.has(key))
    .map(([, { mediaType, titleTmdbId }]) => ({ mediaType, titleTmdbId }));

  return {
    inserts: inserts.sort(comparePersonCreditKeys),
    updates: updates.sort(comparePersonCreditKeys),
    deletes: deletes.sort(comparePersonCreditKeys),
  };
}

function hasStoredFieldChanged(stored: PersonCredit, fresh: PersonCredit): boolean {
  return COMPARED_FIELD_NAMES.some((field) => !sameValue(stored[field], fresh[field]));
}

function sameValue(a: PersonCredit[ComparedField], b: PersonCredit[ComparedField]): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  return a === b;
}
