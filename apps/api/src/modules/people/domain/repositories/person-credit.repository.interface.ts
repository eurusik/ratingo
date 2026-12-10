import { type PersonCredit } from '../entities/person-credit';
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

export interface IPersonCreditRepository {
  findByPerson(personId: string): Promise<PersonCredit[]>;
  applyDiff(
    personId: string,
    diff: PersonCreditDiff,
    application: CreditDiffApplication,
  ): Promise<void>;
  evictUnfollowed(eviction: UnfollowedCreditsEviction): Promise<number>;
}

export const PERSON_CREDIT_REPOSITORY = Symbol('PERSON_CREDIT_REPOSITORY');
