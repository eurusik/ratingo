import { type PersonEnrichmentOutcome } from '../constants/person-tmdb-budget.constants';

export interface IPersonEnrichmentMetrics {
  record(outcome: PersonEnrichmentOutcome): void;
}

export const PERSON_ENRICHMENT_METRICS_PORT = Symbol('PERSON_ENRICHMENT_METRICS_PORT');
