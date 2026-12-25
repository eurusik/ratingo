export const COMMUNITY_RATING_REPOSITORY = Symbol('COMMUNITY_RATING_REPOSITORY');

export interface CommunityRatingSyncResult {
  updated: number;
  reset: number;
}

export interface ICommunityRatingRepository {
  syncWithUserRatings(mediaItemIds: readonly string[]): Promise<CommunityRatingSyncResult>;
  syncAllWithUserRatings(): Promise<CommunityRatingSyncResult>;
}
