import { type Person, type PersonStub } from '../entities/person';

export type PersonDetails = Omit<
  Person,
  'id' | 'detailsSyncedAt' | 'creditsSyncedAt' | 'baselineAt' | 'tmdbGoneAt' | 'syncRetryAt'
>;

export interface FollowedPeopleDueQuery {
  now: Date;
  syncedBefore: Date;
  goneCheckedBefore: Date;
  limit: number;
}

export interface StubCleanupWindow {
  afterPersonId: string | null;
  limit: number;
  now: Date;
}

export interface StubCleanupBatch {
  scanned: number;
  deleted: number;
  lastPersonId: string | null;
}

export interface IPersonRepository {
  findByTmdbId(tmdbId: number): Promise<Person | null>;
  upsertStubs(stubs: PersonStub[]): Promise<void>;
  saveDetails(details: PersonDetails, syncedAt: Date): Promise<Person>;
  recordSyncFailure(personId: string, now: Date): Promise<number | null>;
  markSyncFailed(personId: string, retryAt: Date): Promise<void>;
  markGone(personId: string, at: Date): Promise<void>;
  findFollowedDueForSync(query: FollowedPeopleDueQuery): Promise<number[]>;
  countFollowedAwaitingRetry(now: Date): Promise<number>;
  deleteStubsCoveredByCredits(window: StubCleanupWindow): Promise<StubCleanupBatch>;
}

export const PERSON_REPOSITORY = Symbol('PERSON_REPOSITORY');
