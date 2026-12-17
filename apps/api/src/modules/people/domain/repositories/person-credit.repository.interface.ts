import { type PersonCredit } from '../entities/person-credit';
import { type PersonDocumentSource } from '../entities/person-document';
import { type PersonWorkEvent } from '../entities/person-work-event';
import { type PersonCreditDiff } from '../policies/person-credit-diff.policy';

export interface CreditDiffApplication {
  syncedAt: Date;
  isBaseline: boolean;
  previousCreditsSyncedAt: Date | null;
  workEvents: readonly PersonWorkEvent[];
}

export interface UnfollowedCreditsEviction {
  syncedBefore: Date;
  limit: number;
}

export interface FollowBaseline {
  credits: readonly PersonCredit[];
  baselineAt: Date;
  fetchedAt: Date;
}

export interface IPersonCreditRepository {
  findByPerson(personId: string): Promise<PersonCredit[]>;
  applyDiff(
    personId: string,
    diff: PersonCreditDiff,
    application: CreditDiffApplication,
  ): Promise<void>;
  evictUnfollowed(eviction: UnfollowedCreditsEviction): Promise<number>;
  replaceWithBaseline(personId: string, baseline: FollowBaseline): Promise<void>;
  resetBaseline(personId: string): Promise<void>;
  dropRowsOfUnfollowedWithDocuments(limit: number): Promise<number>;
  findDocumentSources(afterPersonId: string | null, limit: number): Promise<PersonDocumentSource[]>;
}

export const PERSON_CREDIT_REPOSITORY = Symbol('PERSON_CREDIT_REPOSITORY');
