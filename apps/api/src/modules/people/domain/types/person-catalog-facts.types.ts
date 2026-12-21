import { type LibraryState } from '../constants/person-library.constants';

export interface CatalogTitleFacts {
  mediaItemId: string;
  slug: string;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  status: string | null;
  qualityScore: number | null;
  ratingImdb: number | null;
  ratingRottenTomatoes: number | null;
}

export interface LibraryTitleFacts extends CatalogTitleFacts {
  isEligible: boolean;
  state: LibraryState | null;
}
