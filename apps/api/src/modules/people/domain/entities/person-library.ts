import { type MediaType } from '@/common/enums/media-type.enum';

import { type CreditGroup } from '../constants/credit-group';
import { type LibraryState } from '../constants/person-library.constants';

export interface CatalogTitle {
  mediaItemId: string;
  title: string;
  slug: string;
  posterPath: string | null;
  releaseDate: string | null;
}

export interface PersonLibraryCredit {
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: CreditGroup[];
  knownForRank: number | null;
  popularity: number | null;
  catalogTitle: CatalogTitle | null;
  isEligible: boolean;
  state: LibraryState | null;
}

export interface PersonLibraryTotals {
  seen: number;
  total: number;
  inCatalog: number;
}

export interface GroupTotals extends PersonLibraryTotals {
  group: CreditGroup;
}

export interface PersonLibrarySummary {
  totals: PersonLibraryTotals;
  groups: GroupTotals[];
}

export interface GroupProgress {
  group: CreditGroup;
  seen: number;
  inProgress: number;
  total: number;
  inCatalog: number;
}

export interface NextToWatch {
  mediaType: MediaType;
  titleTmdbId: number;
  mediaItemId: string;
  title: string;
  slug: string;
  posterPath: string | null;
  releaseDate: string;
}

export interface PersonProgress {
  groups: GroupProgress[];
  mainGroup: CreditGroup | null;
  nextToWatch: NextToWatch | null;
}
