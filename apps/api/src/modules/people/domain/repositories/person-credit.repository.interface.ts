import { type MediaType } from '@/common/enums/media-type.enum';

import { type PersonCredit } from '../entities/person-credit';

export interface PersonCreditKey {
  mediaType: MediaType;
  titleTmdbId: number;
}

export interface PersonCreditChanges {
  inserts: PersonCredit[];
  updates: PersonCredit[];
  deletes: PersonCreditKey[];
}

export interface IPersonCreditRepository {
  findByPerson(personId: string): Promise<PersonCredit[]>;
  applyChanges(
    personId: string,
    changes: PersonCreditChanges,
    options: { syncedAt: Date; isBaseline: boolean },
  ): Promise<void>;
}

export const PERSON_CREDIT_REPOSITORY = Symbol('PERSON_CREDIT_REPOSITORY');
