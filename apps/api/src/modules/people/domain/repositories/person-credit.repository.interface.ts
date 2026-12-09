import { type PersonCredit } from '../entities/person-credit';
import { type PersonCreditDiff } from '../policies/person-credit-diff.policy';

export interface UnfollowedCreditsEviction {
  syncedBefore: Date;
  limit: number;
}

export interface IPersonCreditRepository {
  findByPerson(personId: string): Promise<PersonCredit[]>;
  applyDiff(
    personId: string,
    diff: PersonCreditDiff,
    options: { syncedAt: Date; isBaseline: boolean },
  ): Promise<void>;
  evictUnfollowed(eviction: UnfollowedCreditsEviction): Promise<number>;
}

export const PERSON_CREDIT_REPOSITORY = Symbol('PERSON_CREDIT_REPOSITORY');
