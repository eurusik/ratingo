import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP, type CreditGroup } from '../constants/credit-group';
import {
  KNOWN_FOR_DEPARTMENT_GROUP,
  KNOWN_FOR_LIMIT,
  KNOWN_FOR_SCORING,
} from '../constants/known-for.constants';
import { type PersonCredit } from '../entities/person-credit';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

const NEUTRAL_FACTOR = 1;

interface ScoredCredit {
  credit: PersonCredit;
  hasAudience: boolean;
  score: number;
}

export function knownForGroupOf(knownForDepartment: string | null): CreditGroup | null {
  return knownForDepartment === null
    ? null
    : (KNOWN_FOR_DEPARTMENT_GROUP.get(knownForDepartment) ?? null);
}

export function rankKnownFor(
  credits: readonly PersonCredit[],
  knownForDepartment: string | null,
): PersonCredit[] {
  const focusGroup = knownForGroupOf(knownForDepartment);
  const focusCredits =
    focusGroup === null ? [] : credits.filter((credit) => credit.creditGroups.includes(focusGroup));
  const focusPicks = bestCredits(focusCredits, focusGroup, KNOWN_FOR_LIMIT);
  const pickedKeys = new Set(focusPicks.map(personCreditKeyOf));
  const fallbackPicks = bestCredits(
    credits.filter((credit) => !pickedKeys.has(personCreditKeyOf(credit))),
    null,
    KNOWN_FOR_LIMIT - focusPicks.length,
  );
  const rankByKey = new Map(
    [...focusPicks, ...fallbackPicks].map((credit, index) => [
      personCreditKeyOf(credit),
      index + 1,
    ]),
  );
  return credits.map((credit) => ({
    ...credit,
    knownForRank: rankByKey.get(personCreditKeyOf(credit)) ?? null,
  }));
}

function bestCredits(
  credits: readonly PersonCredit[],
  focusGroup: CreditGroup | null,
  limit: number,
): PersonCredit[] {
  return credits
    .map((credit) => scoreCredit(credit, focusGroup))
    .sort(compareScoredCredits)
    .slice(0, limit)
    .map(({ credit }) => credit);
}

function compareScoredCredits(a: ScoredCredit, b: ScoredCredit): number {
  if (a.hasAudience !== b.hasAudience) {
    return a.hasAudience ? -1 : 1;
  }
  if (a.score !== b.score) {
    return b.score - a.score;
  }
  return comparePersonCreditKeys(a.credit, b.credit);
}

function scoreCredit(credit: PersonCredit, focusGroup: CreditGroup | null): ScoredCredit {
  return {
    credit,
    hasAudience: credit.voteCount !== null,
    score: audienceFactor(credit) * qualityFactor(credit) * prominence(credit, focusGroup),
  };
}

function prominence(credit: PersonCredit, focusGroup: CreditGroup | null): number {
  const roles = focusGroup === null ? credit.creditGroups : [focusGroup];
  return roles.length === 0
    ? NEUTRAL_FACTOR
    : Math.max(...roles.map((role) => roleProminence(credit, role)));
}

function audienceFactor(credit: PersonCredit): number {
  return credit.voteCount === null ? NEUTRAL_FACTOR : Math.log10(1 + Math.max(credit.voteCount, 0));
}

function qualityFactor(credit: PersonCredit): number {
  if (credit.voteAverage === null) {
    return NEUTRAL_FACTOR;
  }
  const { QUALITY_PRIOR_VOTES, QUALITY_PRIOR_AVERAGE } = KNOWN_FOR_SCORING;
  if (credit.voteCount === null) {
    return credit.voteAverage / QUALITY_PRIOR_AVERAGE;
  }
  const weightedAverage =
    (credit.voteCount * credit.voteAverage + QUALITY_PRIOR_VOTES * QUALITY_PRIOR_AVERAGE) /
    (credit.voteCount + QUALITY_PRIOR_VOTES);
  return weightedAverage / QUALITY_PRIOR_AVERAGE;
}

function roleProminence(credit: PersonCredit, role: CreditGroup): number {
  if (role === CREDIT_GROUP.CREATOR) {
    return NEUTRAL_FACTOR;
  }
  const share = episodeShare(credit);
  return role === CREDIT_GROUP.ACTING ? billingWeight(credit) * share : share;
}

function billingWeight(credit: PersonCredit): number {
  return credit.billingOrder === null
    ? NEUTRAL_FACTOR
    : 1 / (1 + Math.max(credit.billingOrder, 0) / KNOWN_FOR_SCORING.BILLING_HALF_WEIGHT_ORDER);
}

function episodeShare(credit: PersonCredit): number {
  if (credit.mediaType !== MediaType.SHOW || credit.episodeCount === null) {
    return NEUTRAL_FACTOR;
  }
  const episodes = Math.max(credit.episodeCount, 0);
  return episodes / (episodes + KNOWN_FOR_SCORING.EPISODE_HALF_SHARE_COUNT);
}
