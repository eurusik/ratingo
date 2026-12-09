import { type Person, type PersonStub } from '../entities/person';

export type PersonDetails = Omit<
  Person,
  'id' | 'detailsSyncedAt' | 'creditsSyncedAt' | 'baselineAt' | 'tmdbGoneAt'
>;

export interface IPersonRepository {
  findByTmdbId(tmdbId: number): Promise<Person | null>;
  upsertStubs(stubs: PersonStub[]): Promise<void>;
  saveDetails(details: PersonDetails, syncedAt: Date): Promise<Person>;
  markSyncFailed(personId: string, retryAt: Date): Promise<void>;
  markGone(personId: string, at: Date): Promise<void>;
}

export const PERSON_REPOSITORY = Symbol('PERSON_REPOSITORY');
