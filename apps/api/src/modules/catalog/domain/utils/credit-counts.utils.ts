import { type CreditCounts, type TitleCredits } from '../types/title-credits.types';

export function creditCountsOf(credits: TitleCredits): CreditCounts {
  return {
    castCount: distinctPeopleCount(credits.cast),
    crewCount: distinctPeopleCount(credits.crew),
  };
}

export function distinctPeopleCount(credits: ReadonlyArray<{ tmdbId: number }>): number {
  return new Set(credits.map((credit) => credit.tmdbId)).size;
}
