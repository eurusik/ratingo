import { type MediaType } from '@/common/enums/media-type.enum';

import { type SupplementalRatings } from '../ports/supplemental-ratings.port';

import { type BackfillPage } from './backfill-page.interface';

export interface SupplementalRatingsCandidate {
  id: string;
  tmdbId: number | null;
  type: MediaType;
}

export interface SupplementalRatingsFetchResult {
  fetchedAt: Date;
  ratings: SupplementalRatings;
  ratingsChangedAt: Date | null;
}

export interface SupplementalRatingsFetchWindow {
  releasedBy: Date;
  fetchedBefore: Date;
  recentReleaseFrom: Date;
  recentReleaseFetchedBefore: Date;
  settlingReleaseFrom: Date;
}

export interface ISupplementalRatingsBackfillRepository {
  findCandidates(
    page: BackfillPage & SupplementalRatingsFetchWindow,
  ): Promise<SupplementalRatingsCandidate[]>;
  isFetchDue(mediaItemId: string, window: SupplementalRatingsFetchWindow): Promise<boolean>;
  saveFetchResult(mediaItemId: string, result: SupplementalRatingsFetchResult): Promise<void>;
}

export const SUPPLEMENTAL_RATINGS_BACKFILL_REPOSITORY = Symbol(
  'SUPPLEMENTAL_RATINGS_BACKFILL_REPOSITORY',
);
