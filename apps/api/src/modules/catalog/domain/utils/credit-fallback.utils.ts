import { type TitleCredits } from '../types/title-credits.types';

export function withShortCreditsFallback(full: TitleCredits, short: TitleCredits): TitleCredits {
  return {
    cast: full.cast.length > 0 ? full.cast : short.cast,
    crew: full.crew.length > 0 ? full.crew : short.crew,
  };
}

export function castCountWithFallback(storedCastCount: number, shortCastCount: number): number {
  return storedCastCount > 0 ? storedCastCount : shortCastCount;
}
