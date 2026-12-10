export const PERSON_TMDB_BUDGET_DECISION = {
  GRANTED: 'granted',
  OVER_BUDGET: 'over_budget',
  PAUSED: 'paused',
} as const;

export type PersonTmdbBudgetDecision =
  (typeof PERSON_TMDB_BUDGET_DECISION)[keyof typeof PERSON_TMDB_BUDGET_DECISION];

export interface IPersonTmdbBudget {
  tryTake(): Promise<PersonTmdbBudgetDecision>;
  pause(seconds: number): Promise<void>;
}

export const PERSON_TMDB_BUDGET_PORT = Symbol('PERSON_TMDB_BUDGET_PORT');
