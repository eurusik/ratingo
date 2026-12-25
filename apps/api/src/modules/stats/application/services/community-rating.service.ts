import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  COMMUNITY_RATING_REPOSITORY,
  type CommunityRatingSyncResult,
  type ICommunityRatingRepository,
} from '@/modules/stats/domain/repositories/community-rating.repository.interface';

export const RECALCULATION_BATCH_SIZE = 500;

@Injectable()
export class CommunityRatingService {
  private readonly logger = new Logger(CommunityRatingService.name);

  constructor(
    @Inject(COMMUNITY_RATING_REPOSITORY)
    private readonly communityRatings: ICommunityRatingRepository,
  ) {}

  async recalculate(mediaItemIds: readonly string[]): Promise<void> {
    const uniqueIds = [...new Set(mediaItemIds)];
    for (let start = 0; start < uniqueIds.length; start += RECALCULATION_BATCH_SIZE) {
      await this.communityRatings.syncWithUserRatings(
        uniqueIds.slice(start, start + RECALCULATION_BATCH_SIZE),
      );
    }
  }

  async reconcileAll(): Promise<CommunityRatingSyncResult> {
    const result = await this.communityRatings.syncAllWithUserRatings();
    this.logger.log({ message: 'community_ratings.reconciled', ...result });
    return result;
  }
}
