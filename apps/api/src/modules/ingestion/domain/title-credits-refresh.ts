import { type FullCredits } from '@/modules/shared/contracts';

import { type TitleCreditsRefreshTarget } from './repositories/title-credits-refresh.repository.interface';

export const TITLE_CREDITS_REFRESH_OUTCOME = {
  STORED: 'stored',
  ALREADY_STORED: 'already_stored',
  TITLE_GONE: 'title_gone',
  NOT_ON_TMDB: 'not_on_tmdb',
  NO_CREDITS: 'no_credits',
} as const;

type TitleCreditsRefreshOutcome =
  (typeof TITLE_CREDITS_REFRESH_OUTCOME)[keyof typeof TITLE_CREDITS_REFRESH_OUTCOME];

export interface TitleCreditsRefreshResult {
  outcome: TitleCreditsRefreshOutcome;
  castRows: number;
  crewRows: number;
}

export type TitleCreditsRefreshPlan =
  | { fetch: false; result: TitleCreditsRefreshResult }
  | { fetch: true; target: TitleCreditsRefreshTarget };

export type FetchedCreditsDecision =
  | { store: false; result: TitleCreditsRefreshResult }
  | { store: true; credits: FullCredits; result: TitleCreditsRefreshResult };

export function planTitleCreditsRefresh(
  target: TitleCreditsRefreshTarget | null,
): TitleCreditsRefreshPlan {
  if (target === null) {
    return { fetch: false, result: emptyResult(TITLE_CREDITS_REFRESH_OUTCOME.TITLE_GONE) };
  }
  if (target.fullCreditsStored) {
    return { fetch: false, result: emptyResult(TITLE_CREDITS_REFRESH_OUTCOME.ALREADY_STORED) };
  }
  return { fetch: true, target };
}

export function decideFetchedCredits(credits: FullCredits | null): FetchedCreditsDecision {
  if (credits === null) {
    return { store: false, result: emptyResult(TITLE_CREDITS_REFRESH_OUTCOME.NOT_ON_TMDB) };
  }
  if (credits.cast === null && credits.crew === null) {
    return { store: false, result: emptyResult(TITLE_CREDITS_REFRESH_OUTCOME.NO_CREDITS) };
  }
  return {
    store: true,
    credits,
    result: {
      outcome: TITLE_CREDITS_REFRESH_OUTCOME.STORED,
      castRows: credits.cast?.length ?? 0,
      crewRows: credits.crew?.length ?? 0,
    },
  };
}

function emptyResult(outcome: TitleCreditsRefreshOutcome): TitleCreditsRefreshResult {
  return { outcome, castRows: 0, crewRows: 0 };
}
