import { PERSON_CREDIT_TYPE, type NormalizedPersonCredit } from '@/modules/shared/contracts';

import { CREDIT_GROUP_VALUES, type CreditGroup } from '../constants/credit-group';
import { type PersonCredit } from '../entities/person-credit';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

import { creditGroupOf, isDroppedCredit } from './credit-classification.policy';

const CHARACTER_SEPARATOR = ' / ';

interface GroupedCredit {
  credit: NormalizedPersonCredit;
  group: CreditGroup;
}

export function mergePersonCredits(rawCredits: readonly NormalizedPersonCredit[]): PersonCredit[] {
  const creditsByTitle = new Map<string, GroupedCredit[]>();
  for (const credit of rawCredits) {
    const group = isDroppedCredit(credit) ? null : creditGroupOf(credit);
    if (group === null) {
      continue;
    }
    const key = personCreditKeyOf(credit);
    const titleCredits = creditsByTitle.get(key) ?? [];
    titleCredits.push({ credit, group });
    creditsByTitle.set(key, titleCredits);
  }
  return [...creditsByTitle.values()].map(mergeTitleCredits).sort(comparePersonCreditKeys);
}

function mergeTitleCredits(titleCredits: readonly GroupedCredit[]): PersonCredit {
  const credits = titleCredits.map(({ credit }) => credit);
  const castCredits = credits.filter((credit) => credit.creditType === PERSON_CREDIT_TYPE.CAST);
  const crewCredits = credits.filter((credit) => credit.creditType === PERSON_CREDIT_TYPE.CREW);
  const [{ mediaType, titleTmdbId }] = credits;

  return {
    mediaType,
    titleTmdbId,
    creditGroups: CREDIT_GROUP_VALUES.filter((group) =>
      titleCredits.some((titleCredit) => titleCredit.group === group),
    ),
    jobs: sortedUniqueTexts(crewCredits.map((credit) => credit.job)),
    character: joinCharacters(castCredits.map((credit) => credit.character)),
    title: firstText(credits.map((credit) => credit.title)) ?? '',
    originalTitle: firstText(credits.map((credit) => credit.originalTitle)),
    posterPath: firstText(credits.map((credit) => credit.posterPath)),
    releaseDate: firstText(credits.map((credit) => credit.releaseDate)),
    episodeCount: largest(credits.map((credit) => credit.episodeCount)),
    billingOrder: smallest(castCredits.map((credit) => credit.order)),
    genreIds: [...new Set(credits.flatMap((credit) => credit.genreIds))].sort((a, b) => a - b),
    voteCount: largest(credits.map((credit) => credit.voteCount)),
    voteAverage: largest(credits.map((credit) => credit.voteAverage)),
    popularity: largest(credits.map((credit) => credit.popularity)),
    knownForRank: null,
    isBaseline: false,
  };
}

function sortedUniqueTexts(values: readonly (string | null)[]): string[] {
  const texts = values.map((value) => value?.trim() ?? '').filter((value) => value !== '');
  return [...new Set(texts)].sort(compareTexts);
}

function firstText(values: readonly (string | null)[]): string | null {
  return sortedUniqueTexts(values)[0] ?? null;
}

function joinCharacters(characters: readonly (string | null)[]): string | null {
  const uniqueCharacters = sortedUniqueTexts(characters);
  return uniqueCharacters.length > 0 ? uniqueCharacters.join(CHARACTER_SEPARATOR) : null;
}

function compareTexts(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function knownNumbers(values: readonly (number | null)[]): number[] {
  return values.filter((value): value is number => value !== null);
}

function largest(values: readonly (number | null)[]): number | null {
  const known = knownNumbers(values);
  return known.length > 0 ? Math.max(...known) : null;
}

function smallest(values: readonly (number | null)[]): number | null {
  const known = knownNumbers(values);
  return known.length > 0 ? Math.min(...known) : null;
}
