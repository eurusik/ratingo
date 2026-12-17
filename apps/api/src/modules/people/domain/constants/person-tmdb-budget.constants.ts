export const PERSON_INTERACTIVE_SYNCS_PER_SECOND = 2;

export const PERSON_TMDB_PAUSE_SECONDS = {
  MIN: 1,
  MAX: 60,
  DEFAULT: 10,
} as const;

export const PERSON_ENRICHMENT_OUTCOME = {
  SYNCED: 'synced',
  GONE: 'gone',
  FAILED: 'failed',
  OVER_BUDGET: 'over_budget',
  PAUSED: 'paused',
  BUDGET_UNAVAILABLE: 'budget_unavailable',
  BOT_SKIPPED: 'bot_skipped',
} as const;

export type PersonEnrichmentOutcome =
  (typeof PERSON_ENRICHMENT_OUTCOME)[keyof typeof PERSON_ENRICHMENT_OUTCOME];
