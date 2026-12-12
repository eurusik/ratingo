import { firstOrUndefined } from '@/common/utils/array.utils';

import { CREDIT_GROUP_VALUES, type CreditGroup } from '../constants/credit-group';
import {
  LIBRARY_STATE,
  NEXT_TO_WATCH_EXCLUDED_STATE,
  NEXT_TO_WATCH_START_ORDER,
  SEEN_LIBRARY_STATES,
} from '../constants/person-library.constants';
import {
  type GroupProgress,
  type GroupTotals,
  type NextToWatch,
  type PersonLibraryCredit,
  type PersonProgress,
} from '../entities/person-library';
import { comparePersonCreditKeys } from '../utils/person-credit-key';

import { isCountableIn, type CountableCredit } from './countable-credit.policy';
import {
  compareKnownForScores,
  knownForGroupOf,
  knownForScoreOf,
  type KnownForScore,
} from './known-for.policy';

function isSeen(credit: PersonLibraryCredit): boolean {
  return (
    credit.catalogTitle !== null &&
    credit.state !== null &&
    SEEN_LIBRARY_STATES[credit.mediaType].includes(credit.state)
  );
}

function isInProgress(credit: PersonLibraryCredit): boolean {
  return credit.catalogTitle !== null && credit.state === LIBRARY_STATE.WATCHING;
}

function countableViewOf(credit: PersonLibraryCredit): CountableCredit {
  return {
    mediaType: credit.mediaType,
    releaseDate: credit.releaseDate ?? credit.catalogTitle?.releaseDate ?? null,
    episodeCount: credit.episodeCount,
    character: credit.character,
  };
}

function countsIn(credit: PersonLibraryCredit, group: CreditGroup, today: string): boolean {
  return (
    credit.creditGroups.includes(group) && isCountableIn(countableViewOf(credit), group, today)
  );
}

export function isCountedCredit(credit: PersonLibraryCredit, today: string): boolean {
  return credit.creditGroups.some((group) => countsIn(credit, group, today));
}

function progressOfGroup(
  group: CreditGroup,
  credits: readonly PersonLibraryCredit[],
  today: string,
): GroupProgress {
  const inGroup = credits.filter((credit) => countsIn(credit, group, today));
  return {
    group,
    seen: inGroup.filter(isSeen).length,
    inProgress: inGroup.filter(isInProgress).length,
    total: inGroup.length,
    inCatalog: inGroup.filter((credit) => credit.catalogTitle !== null).length,
  };
}

export function computeGroupProgress(
  credits: readonly PersonLibraryCredit[],
  today: string,
): GroupProgress[] {
  return CREDIT_GROUP_VALUES.map((group) => progressOfGroup(group, credits, today)).filter(
    (progress) => progress.total > 0,
  );
}

type GroupRank = Pick<GroupTotals, 'group' | 'seen' | 'total'>;

function knownOrLargest(
  groups: readonly GroupRank[],
  known: CreditGroup | null,
): CreditGroup | null {
  if (known !== null && groups.some((progress) => progress.group === known)) {
    return known;
  }
  const largest = groups.reduce<GroupRank | null>(
    (best, progress) => (best === null || progress.total > best.total ? progress : best),
    null,
  );
  return largest?.group ?? null;
}

export function mainGroupOf(
  groups: readonly GroupRank[],
  knownForDepartment: string | null,
): CreditGroup | null {
  const mostSeen = Math.max(0, ...groups.map((progress) => progress.seen));
  const candidates =
    mostSeen === 0 ? groups : groups.filter((progress) => progress.seen === mostSeen);
  return knownOrLargest(candidates, knownForGroupOf(knownForDepartment));
}

export function mainGroupTotalsOf(
  groups: readonly GroupTotals[],
  knownForDepartment: string | null,
): GroupTotals | null {
  const main = mainGroupOf(groups, knownForDepartment);
  return groups.find((totals) => totals.group === main) ?? null;
}

function compareNullsLast(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return direction * (a - b);
}

interface NextCandidate {
  credit: PersonLibraryCredit;
  score: KnownForScore;
}

function startOrder(credit: PersonLibraryCredit): number {
  if (credit.state === LIBRARY_STATE.PLANNED) {
    return NEXT_TO_WATCH_START_ORDER.PLANNED;
  }
  return credit.state === LIBRARY_STATE.WATCHING
    ? NEXT_TO_WATCH_START_ORDER.WATCHING
    : NEXT_TO_WATCH_START_ORDER.NOT_STARTED;
}

function compareForNextToWatch(a: NextCandidate, b: NextCandidate): number {
  return (
    startOrder(a.credit) - startOrder(b.credit) ||
    compareNullsLast(a.credit.knownForRank, b.credit.knownForRank, 1) ||
    compareKnownForScores(a.score, b.score) ||
    comparePersonCreditKeys(a.credit, b.credit)
  );
}

function isWatchableNow(credit: PersonLibraryCredit, group: CreditGroup, today: string): boolean {
  const catalogReleaseDate = credit.catalogTitle?.releaseDate ?? null;
  return (
    countsIn(credit, group, today) &&
    credit.isEligible &&
    catalogReleaseDate !== null &&
    catalogReleaseDate <= today &&
    !isSeen(credit) &&
    credit.state !== NEXT_TO_WATCH_EXCLUDED_STATE
  );
}

function toNextToWatch(credit: PersonLibraryCredit): NextToWatch | null {
  const { catalogTitle } = credit;
  const releaseDate = catalogTitle?.releaseDate ?? null;
  if (catalogTitle === null || releaseDate === null) {
    return null;
  }
  return {
    mediaType: credit.mediaType,
    titleTmdbId: credit.titleTmdbId,
    mediaItemId: catalogTitle.mediaItemId,
    title: catalogTitle.title,
    slug: catalogTitle.slug,
    posterPath: catalogTitle.posterPath,
    releaseDate,
  };
}

export function pickNextToWatch(
  credits: readonly PersonLibraryCredit[],
  group: CreditGroup | null,
  today: string,
): NextToWatch | null {
  if (group === null) {
    return null;
  }
  const best = firstOrUndefined(
    credits
      .filter((credit) => isWatchableNow(credit, group, today))
      .map((credit) => ({ credit, score: knownForScoreOf(credit, group) }))
      .sort(compareForNextToWatch),
  );
  return best === undefined ? null : toNextToWatch(best.credit);
}

export function computePersonProgress(
  credits: readonly PersonLibraryCredit[],
  knownForDepartment: string | null,
  today: string,
): PersonProgress {
  const groups = computeGroupProgress(credits, today);
  const mainGroup = mainGroupOf(groups, knownForDepartment);
  return {
    groups,
    mainGroup,
    nextToWatch: pickNextToWatch(credits, mainGroup, today),
  };
}
