import {
  type GroupTotals,
  type PersonLibraryCredit,
  type PersonLibraryTotals,
} from '../entities/person-library';
import { type UpcomingCreditCandidate } from '../entities/person-upcoming';

export interface IPersonLibraryRepository {
  findCredits(userId: string, personId: string): Promise<PersonLibraryCredit[]>;
  findTotals(userId: string, personTmdbIds: number[]): Promise<Map<number, PersonLibraryTotals>>;
  findGroupTotals(userId: string, personTmdbIds: number[]): Promise<Map<number, GroupTotals[]>>;
  findUpcomingCandidates(
    userId: string,
    today: string,
    personTmdbIds: number[] | null,
  ): Promise<UpcomingCreditCandidate[]>;
}

export const PERSON_LIBRARY_REPOSITORY = Symbol('PERSON_LIBRARY_REPOSITORY');
