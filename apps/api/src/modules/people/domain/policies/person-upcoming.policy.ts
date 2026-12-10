import { firstOrUndefined } from '@/common/utils/array.utils';

import { type CreditGroup } from '../constants/credit-group';
import {
  type UpcomingCreditCandidate,
  type UpcomingTitle,
  type UpcomingTitlePerson,
} from '../entities/person-upcoming';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

function matchesFollowedGroups(candidate: UpcomingCreditCandidate): boolean {
  const followed: CreditGroup[] | null = candidate.notifyGroups;
  return followed === null || candidate.creditGroups.some((group) => followed.includes(group));
}

function toPerson(candidate: UpcomingCreditCandidate): UpcomingTitlePerson {
  return {
    tmdbId: candidate.personTmdbId,
    name: candidate.personName,
    profilePath: candidate.personProfilePath,
    creditGroups: candidate.creditGroups,
    character: candidate.character,
  };
}

function comparePeople(a: UpcomingTitlePerson, b: UpcomingTitlePerson): number {
  return a.name.localeCompare(b.name) || a.tmdbId - b.tmdbId;
}

function toTitle(candidates: UpcomingCreditCandidate[]): UpcomingTitle {
  const [first] = candidates;
  return {
    mediaType: first.mediaType,
    titleTmdbId: first.titleTmdbId,
    title: first.title,
    posterPath: first.posterPath,
    releaseDate: first.releaseDate,
    catalogMedia: first.catalogMedia,
    people: candidates.map(toPerson).sort(comparePeople),
  };
}

function popularityOf(candidates: readonly UpcomingCreditCandidate[]): number {
  return Math.max(...candidates.map((candidate) => candidate.popularity ?? 0));
}

function compareTitles(
  a: UpcomingTitle,
  b: UpcomingTitle,
  popularity: Map<string, number>,
): number {
  if (a.releaseDate !== b.releaseDate) {
    if (a.releaseDate === null) {
      return 1;
    }
    if (b.releaseDate === null) {
      return -1;
    }
    return a.releaseDate < b.releaseDate ? -1 : 1;
  }
  const popularityDelta =
    (popularity.get(personCreditKeyOf(b)) ?? 0) - (popularity.get(personCreditKeyOf(a)) ?? 0);
  return popularityDelta || comparePersonCreditKeys(a, b);
}

export function buildUpcomingTitles(
  candidates: readonly UpcomingCreditCandidate[],
): UpcomingTitle[] {
  const byTitle = new Map<string, UpcomingCreditCandidate[]>();
  for (const candidate of candidates.filter(matchesFollowedGroups)) {
    const key = personCreditKeyOf(candidate);
    byTitle.set(key, [...(byTitle.get(key) ?? []), candidate]);
  }
  const popularity = new Map(
    [...byTitle].map(([key, group]) => [key, popularityOf(group)] as const),
  );
  return [...byTitle.values()].map(toTitle).sort((a, b) => compareTitles(a, b, popularity));
}

export function nextUpcomingByPerson(
  candidates: readonly UpcomingCreditCandidate[],
  personTmdbIds: readonly number[],
): Map<number, UpcomingTitle> {
  const next = new Map<number, UpcomingTitle>();
  for (const tmdbId of personTmdbIds) {
    const first = firstOrUndefined(
      buildUpcomingTitles(candidates.filter((candidate) => candidate.personTmdbId === tmdbId)),
    );
    if (first !== undefined) {
      next.set(tmdbId, first);
    }
  }
  return next;
}
