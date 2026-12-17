import { type CreditGroup } from '../constants/credit-group';
import {
  type FollowedPersonRecord,
  type Page,
  type PageRequest,
  type PersonRef,
} from '../entities/followed-person';
import { type PersonFollow, type PersonFollowSettings } from '../entities/person-follow';

export interface IPersonFollowRepository {
  findPersonRef(tmdbId: number): Promise<PersonRef | null>;
  isFollowed(personId: string): Promise<boolean>;
  upsert(
    userId: string,
    personId: string,
    notifyGroups?: CreditGroup[] | null,
  ): Promise<PersonFollow>;
  remove(userId: string, personTmdbId: number): Promise<void>;
  findPage(userId: string, page: PageRequest): Promise<Page<FollowedPersonRecord>>;
  findSettings(userId: string, personTmdbId: number): Promise<PersonFollowSettings | null>;
  findTmdbIds(userId: string): Promise<number[]>;
}

export const PERSON_FOLLOW_REPOSITORY = Symbol('PERSON_FOLLOW_REPOSITORY');
