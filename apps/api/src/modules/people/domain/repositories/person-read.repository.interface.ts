import { type Person } from '../entities/person';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
  type PersonCreditView,
  type PersonGroupSummary,
} from '../types/person-read.types';

export interface IPersonReadRepository {
  findByTmdbId(tmdbId: number): Promise<Person | null>;
  listGroupSummaries(personId: string, today: string): Promise<PersonGroupSummary[]>;
  listCredits(
    personId: string,
    filter: PersonCreditsFilter,
    today: string,
  ): Promise<PersonCreditsSlice>;
  listComingUp(personId: string, today: string): Promise<PersonCreditView[]>;
  listKnownFor(personId: string, today: string): Promise<PersonCreditView[]>;
}

export const PERSON_READ_REPOSITORY = Symbol('PERSON_READ_REPOSITORY');
