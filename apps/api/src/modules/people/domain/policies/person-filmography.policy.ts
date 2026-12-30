import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP_VALUES } from '../constants/credit-group';
import { KNOWN_FOR_LIMIT } from '../constants/known-for.constants';
import {
  PERSON_CREDITS_DECADE,
  PERSON_CREDITS_SORT,
  PERSON_PAGE_LIMITS,
  type PersonCreditsSort,
} from '../constants/person-page.constants';
import { type PersonCredit } from '../entities/person-credit';
import { type PersonLibraryCredit } from '../entities/person-library';
import {
  type CatalogTitleFacts,
  type LibraryTitleFacts,
} from '../types/person-catalog-facts.types';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
  type PersonCreditView,
  type PersonExternalRatings,
  type PersonGroupSummary,
} from '../types/person-read.types';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

import { isUpcomingCredit } from './upcoming-credit.policy';

type ViewComparator = (a: PersonCreditView, b: PersonCreditView) => number;

function personCreditViewOf(
  credit: PersonCredit,
  facts: CatalogTitleFacts | undefined,
  today: string,
): PersonCreditView {
  const status = facts?.status ?? null;
  return {
    credit: { ...credit, posterPath: facts?.posterPath ?? credit.posterPath },
    media:
      facts === undefined
        ? null
        : {
            id: facts.mediaItemId,
            slug: facts.slug,
            stats: { qualityScore: facts.qualityScore },
            externalRatings: externalRatingsOf(facts),
          },
    status,
    isUpcoming: isUpcomingCredit({ ...credit, catalogStatus: status }, today),
  };
}

export function personCreditViewsOf(
  credits: readonly PersonCredit[],
  factsByKey: ReadonlyMap<string, CatalogTitleFacts>,
  today: string,
): PersonCreditView[] {
  return credits.map((credit) =>
    personCreditViewOf(credit, factsByKey.get(personCreditKeyOf(credit)), today),
  );
}

export function summarizeCreditGroups(views: readonly PersonCreditView[]): PersonGroupSummary[] {
  return CREDIT_GROUP_VALUES.flatMap((group) => {
    const inGroup = views.filter((view) => view.credit.creditGroups.includes(group));
    if (inGroup.length === 0) {
      return [];
    }
    return [
      {
        group,
        total: inGroup.length,
        movies: inGroup.filter((view) => view.credit.mediaType === MediaType.MOVIE).length,
        shows: inGroup.filter((view) => view.credit.mediaType === MediaType.SHOW).length,
        upcoming: inGroup.filter((view) => view.isUpcoming).length,
      },
    ];
  });
}

export function comingUpOf(views: readonly PersonCreditView[]): PersonCreditView[] {
  return views
    .filter((view) => view.isUpcoming)
    .sort(byOrder(undatedLast, byReleaseDate(1), byCreditKey))
    .slice(0, PERSON_PAGE_LIMITS.COMING_UP);
}

export function knownForOf(views: readonly PersonCreditView[]): PersonCreditView[] {
  return views
    .filter((view) => view.credit.knownForRank !== null)
    .sort(byOrder(byKnownForRank, byCreditKey))
    .slice(0, KNOWN_FOR_LIMIT);
}

export function sliceCredits(
  views: readonly PersonCreditView[],
  filter: PersonCreditsFilter,
): PersonCreditsSlice {
  const matching = views
    .filter((view) => matchesFilter(view, filter))
    .sort(byOrder(undatedLast, ...primaryOrder(filter.sort), byCreditKey));
  const page = matching.slice(filter.offset, filter.offset + filter.limit + 1);
  return { items: page.slice(0, filter.limit), hasMore: page.length > filter.limit };
}

function matchesFilter(view: PersonCreditView, filter: PersonCreditsFilter): boolean {
  const { credit } = view;
  return (
    credit.creditGroups.includes(filter.group) &&
    (filter.type === undefined || credit.mediaType === filter.type) &&
    (filter.decade === undefined || isInDecade(credit.releaseDate, filter.decade)) &&
    (!filter.upcoming || view.isUpcoming)
  );
}

function isInDecade(releaseDate: string | null, year: number): boolean {
  if (releaseDate === null) {
    return false;
  }
  const decadeStart = Math.floor(year / PERSON_CREDITS_DECADE.YEARS) * PERSON_CREDITS_DECADE.YEARS;
  return (
    releaseDate >= `${decadeStart}-01-01` &&
    releaseDate < `${decadeStart + PERSON_CREDITS_DECADE.YEARS}-01-01`
  );
}

function primaryOrder(sort: PersonCreditsSort): ViewComparator[] {
  switch (sort) {
    case PERSON_CREDITS_SORT.OLDEST:
      return [byReleaseDate(1)];
    case PERSON_CREDITS_SORT.TOP:
      return [
        inCatalogFirst,
        byDescendingNullsLast((view) => view.media?.stats.qualityScore ?? null),
        byDescendingNullsLast((view) => view.credit.voteCount),
      ];
    case PERSON_CREDITS_SORT.NEWEST:
      return [byReleaseDate(-1)];
  }
}

function byOrder(...comparators: ViewComparator[]): ViewComparator {
  return (a, b) => {
    for (const compare of comparators) {
      const order = compare(a, b);
      if (order !== 0) {
        return order;
      }
    }
    return 0;
  };
}

const undatedLast: ViewComparator = (a, b) =>
  Number(a.credit.releaseDate === null) - Number(b.credit.releaseDate === null);

const inCatalogFirst: ViewComparator = (a, b) =>
  Number(a.media === null) - Number(b.media === null);

const byCreditKey: ViewComparator = (a, b) => comparePersonCreditKeys(a.credit, b.credit);

const byKnownForRank: ViewComparator = (a, b) =>
  (a.credit.knownForRank ?? 0) - (b.credit.knownForRank ?? 0);

function byReleaseDate(direction: 1 | -1): ViewComparator {
  return (a, b) => {
    const left = a.credit.releaseDate;
    const right = b.credit.releaseDate;
    if (left === null || right === null || left === right) {
      return 0;
    }
    return left < right ? -direction : direction;
  };
}

function byDescendingNullsLast(valueOf: (view: PersonCreditView) => number | null): ViewComparator {
  return (a, b) => {
    const left = valueOf(a);
    const right = valueOf(b);
    if (left === right) {
      return 0;
    }
    if (left === null) {
      return 1;
    }
    if (right === null) {
      return -1;
    }
    return right - left;
  };
}

function externalRatingsOf(facts: CatalogTitleFacts): PersonExternalRatings {
  return {
    imdb: positiveOrNull(facts.ratingImdb),
    rottenTomatoes: positiveOrNull(facts.ratingRottenTomatoes),
  };
}

function positiveOrNull(value: number | null): number | null {
  return value !== null && value > 0 ? value : null;
}

export function personLibraryCreditsOf(
  credits: readonly PersonCredit[],
  factsByKey: ReadonlyMap<string, LibraryTitleFacts>,
): PersonLibraryCredit[] {
  return credits.map((credit) => {
    const facts = factsByKey.get(personCreditKeyOf(credit));
    return {
      mediaType: credit.mediaType,
      titleTmdbId: credit.titleTmdbId,
      creditGroups: credit.creditGroups,
      releaseDate: credit.releaseDate,
      episodeCount: credit.episodeCount,
      character: credit.character,
      billingOrder: credit.billingOrder,
      voteCount: credit.voteCount,
      voteAverage: credit.voteAverage,
      knownForRank: credit.knownForRank,
      catalogTitle:
        facts === undefined
          ? null
          : {
              mediaItemId: facts.mediaItemId,
              title: facts.title,
              slug: facts.slug,
              posterPath: facts.posterPath,
              releaseDate: facts.releaseDate,
            },
      isEligible: facts?.isEligible ?? true,
      state: facts?.state ?? null,
    };
  });
}
