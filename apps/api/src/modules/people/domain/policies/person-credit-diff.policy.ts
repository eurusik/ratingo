import { CREDIT_METRIC_CHANGE_TOLERANCE } from '../constants/person-sync.constants';
import { type PersonCredit } from '../entities/person-credit';
import {
  comparePersonCreditKeys,
  personCreditKeyOf,
  type PersonCreditKey,
} from '../utils/person-credit-key';

type AudienceMetric = 'voteCount' | 'voteAverage' | 'popularity';

type ComparedField = Exclude<keyof PersonCredit, 'isBaseline' | AudienceMetric>;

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
  knownForRank: true,
};

const AUDIENCE_METRICS: Readonly<Record<AudienceMetric, true>> = {
  voteCount: true,
  voteAverage: true,
  popularity: true,
};

const COMPARED_FIELD_NAMES = Object.keys(COMPARED_FIELDS) as ComparedField[];

const AUDIENCE_METRIC_NAMES = Object.keys(AUDIENCE_METRICS) as AudienceMetric[];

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
    } else if (hasCreditChanged(storedCredit, freshCredit)) {
      updates.push({
        ...freshCredit,
        ...knownAudienceMetrics(storedCredit, freshCredit),
        isBaseline: storedCredit.isBaseline,
      });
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

export function hasAudienceMetricMoved(stored: number | null, fresh: number | null): boolean {
  if (fresh === null) {
    return false;
  }
  if (stored === null) {
    return true;
  }
  const scale = Math.max(Math.abs(stored), Math.abs(fresh));
  return Math.abs(fresh - stored) > scale * CREDIT_METRIC_CHANGE_TOLERANCE;
}

function hasCreditChanged(stored: PersonCredit, fresh: PersonCredit): boolean {
  return (
    COMPARED_FIELD_NAMES.some((field) => !sameValue(stored[field], fresh[field])) ||
    AUDIENCE_METRIC_NAMES.some((metric) => hasAudienceMetricMoved(stored[metric], fresh[metric]))
  );
}

function knownAudienceMetrics(
  stored: PersonCredit,
  fresh: PersonCredit,
): Pick<PersonCredit, AudienceMetric> {
  return {
    voteCount: fresh.voteCount ?? stored.voteCount,
    voteAverage: fresh.voteAverage ?? stored.voteAverage,
    popularity: fresh.popularity ?? stored.popularity,
  };
}

function sameValue(a: PersonCredit[ComparedField], b: PersonCredit[ComparedField]): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  return a === b;
}
