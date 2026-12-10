import { type NormalizedPerson, type PersonFetchMode } from '@/modules/shared/contracts';

export interface IPersonMetadataPort {
  fetchPerson(tmdbId: number, mode: PersonFetchMode): Promise<NormalizedPerson | null>;
}

export const PERSON_METADATA_PORT = Symbol('PERSON_METADATA_PORT');
