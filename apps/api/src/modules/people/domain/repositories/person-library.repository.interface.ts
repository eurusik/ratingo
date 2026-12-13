import { type PersonLibraryCredit, type PersonLibrarySummary } from '../entities/person-library';
import { type UpcomingCreditCandidate } from '../entities/person-upcoming';

export interface IPersonLibraryRepository {
  findCredits(userId: string, personId: string): Promise<PersonLibraryCredit[]>;
  findSummaries(
    userId: string,
    personTmdbIds: number[],
    today: string,
  ): Promise<Map<number, PersonLibrarySummary>>;
  findUpcomingCandidates(
    userId: string,
    today: string,
    personTmdbIds: number[] | null,
  ): Promise<UpcomingCreditCandidate[]>;
}

export const PERSON_LIBRARY_REPOSITORY = Symbol('PERSON_LIBRARY_REPOSITORY');
