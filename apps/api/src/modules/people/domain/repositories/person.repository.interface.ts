import { type Person, type PersonStub } from '../entities/person';

export type PersonDetails = Omit<
  Person,
  'id' | 'detailsSyncedAt' | 'creditsSyncedAt' | 'baselineAt' | 'tmdbGoneAt'
>;

export interface FollowedPeopleDueQuery {
  now: Date;
  syncedBefore: Date;
  goneCheckedBefore: Date;
  limit: number;
}

export interface IPersonRepository {
  findByTmdbId(tmdbId: number): Promise<Person | null>;
  upsertStubs(stubs: PersonStub[]): Promise<void>;
  saveDetails(details: PersonDetails, syncedAt: Date): Promise<Person>;
  incrementSyncFailCount(personId: string): Promise<number>;
  markSyncFailed(personId: string, retryAt: Date): Promise<void>;
  markGone(personId: string, at: Date): Promise<void>;
  findFollowedDueForSync(query: FollowedPeopleDueQuery): Promise<number[]>;
  countFollowedAwaitingRetry(now: Date): Promise<number>;
}

export const PERSON_REPOSITORY = Symbol('PERSON_REPOSITORY');
