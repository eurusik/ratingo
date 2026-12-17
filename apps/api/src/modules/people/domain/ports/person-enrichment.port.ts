import { type Visitor } from '@/common/types/visitor.types';

import { type Person } from '../entities/person';

export interface IPersonEnrichmentPort {
  refreshForView(person: Person, visitor: Visitor): Promise<Person>;
}

export const PERSON_ENRICHMENT_PORT = Symbol('PERSON_ENRICHMENT_PORT');
