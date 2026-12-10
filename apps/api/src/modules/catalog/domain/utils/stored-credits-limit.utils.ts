import {
  type FullCastCredit,
  type FullCredits,
  type FullCrewCredit,
} from '@/modules/shared/contracts';

import { KEY_CREW_JOB_CODES, PRODUCER_JOB_CODES } from '../constants/credit-grouping.constants';
import { STORED_CAST_LIMIT, STORED_CREW_LIMIT } from '../constants/stored-credits.constants';

import { creditCodeOf } from './credit-code.utils';

interface Ranked<T> {
  credit: T;
  position: number;
}

type RankOrder<T> = (a: Ranked<T>, b: Ranked<T>) => number;

export function limitStoredCredits(credits: FullCredits): FullCredits {
  return {
    cast: credits.cast && keepTopInPlace(credits.cast, STORED_CAST_LIMIT, castRank),
    crew: credits.crew && keepTopInPlace(credits.crew, STORED_CREW_LIMIT, crewRank),
  };
}

function keepTopInPlace<T>(credits: T[], limit: number, rank: RankOrder<T>): T[] {
  if (credits.length <= limit) {
    return credits;
  }
  const kept = new Set(
    credits
      .map((credit, position) => ({ credit, position }))
      .sort(rank)
      .slice(0, limit)
      .map(({ position }) => position),
  );
  return credits.filter((_, position) => kept.has(position));
}

const castRank: RankOrder<FullCastCredit> = (a, b) =>
  episodesOf(b.credit) - episodesOf(a.credit) ||
  billingOf(a.credit) - billingOf(b.credit) ||
  a.position - b.position;

const RANKED_JOB_CODES: readonly string[] = [...KEY_CREW_JOB_CODES, ...PRODUCER_JOB_CODES];

const crewRank: RankOrder<FullCrewCredit> = (a, b) =>
  jobRankOf(a.credit) - jobRankOf(b.credit) ||
  episodesOf(b.credit) - episodesOf(a.credit) ||
  a.position - b.position;

function episodesOf(credit: { episodeCount: number | null }): number {
  return credit.episodeCount ?? 0;
}

function billingOf(credit: FullCastCredit): number {
  return credit.billingOrder ?? Number.MAX_SAFE_INTEGER;
}

function jobRankOf(credit: FullCrewCredit): number {
  const rank = RANKED_JOB_CODES.indexOf(creditCodeOf(credit.job));
  return rank === -1 ? RANKED_JOB_CODES.length : rank;
}
