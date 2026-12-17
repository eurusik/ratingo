import { type VisitorKind } from '@/common/enums/visitor-kind.enum';

import { type Person } from '../entities/person';

export interface IPersonEnrichmentPort {
  refreshForView(person: Person, visitor: VisitorKind): Promise<Person>;
}

export const PERSON_ENRICHMENT_PORT = Symbol('PERSON_ENRICHMENT_PORT');
