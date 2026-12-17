import { type MediaType } from '@/common/enums/media-type.enum';

import { type CreditGroup } from '../constants/credit-group';
import { type PersonCreditsSort } from '../constants/person-page.constants';
import { type PersonCredit } from '../entities/person-credit';

interface PersonLinkedMediaStats {
  qualityScore: number | null;
}

export interface PersonExternalRatings {
  imdb: number | null;
  rottenTomatoes: number | null;
}

export interface PersonLinkedMedia {
  id: string;
  slug: string;
  stats: PersonLinkedMediaStats;
  externalRatings: PersonExternalRatings;
}

export interface PersonCreditView {
  credit: PersonCredit;
  media: PersonLinkedMedia | null;
  status: string | null;
  isUpcoming: boolean;
}

export interface PersonGroupSummary {
  group: CreditGroup;
  total: number;
  movies: number;
  shows: number;
  upcoming: number;
}

export interface PersonCreditsFilter {
  group: CreditGroup;
  type?: MediaType;
  decade?: number;
  upcoming: boolean;
  sort: PersonCreditsSort;
  limit: number;
  offset: number;
}

export interface PersonCreditsSlice {
  items: PersonCreditView[];
  hasMore: boolean;
}

export interface PersonFilmography {
  listGroupSummaries(): Promise<PersonGroupSummary[]>;
  listCredits(filter: PersonCreditsFilter): Promise<PersonCreditsSlice>;
  listComingUp(): Promise<PersonCreditView[]>;
  listKnownFor(): Promise<PersonCreditView[]>;
}
