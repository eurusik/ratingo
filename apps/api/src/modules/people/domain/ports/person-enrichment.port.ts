import { type Person } from '../entities/person';

export interface IPersonEnrichmentPort {
  refreshForView(person: Person): Promise<Person>;
}

export const PERSON_ENRICHMENT_PORT = Symbol('PERSON_ENRICHMENT_PORT');
