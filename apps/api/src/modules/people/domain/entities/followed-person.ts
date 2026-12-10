import { type CreditGroup } from '../constants/credit-group';

import { type PersonLibraryTotals } from './person-library';
import { type UpcomingTitle } from './person-upcoming';

export interface PersonRef {
  personId: string;
  tmdbId: number;
  knownForDepartment: string | null;
  baselineAt: Date | null;
}

export interface FollowedPersonRecord {
  personId: string;
  tmdbId: number;
  name: string;
  profilePath: string | null;
  knownForDepartment: string | null;
  notifyGroups: CreditGroup[] | null;
  followedAt: Date;
}

export interface FollowedPerson extends FollowedPersonRecord {
  progress: PersonLibraryTotals;
  mainGroup: CreditGroup | null;
  mainGroupProgress: PersonLibraryTotals | null;
  nextUpcoming: UpcomingTitle | null;
}

export interface PageRequest {
  limit: number;
  offset: number;
}

export interface Page<T> {
  items: T[];
  total: number;
}
