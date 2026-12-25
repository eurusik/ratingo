import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import {
  UserMediaRatingChangedEvent,
  UserMediaRatingsImportedEvent,
} from '@/modules/user-media/public';

import { CommunityRatingService } from '../services/community-rating.service';

@Injectable()
export class CommunityRatingChangedListener {
  private readonly logger = new Logger(CommunityRatingChangedListener.name);

  constructor(private readonly communityRatingService: CommunityRatingService) {}

  @OnEvent(UserMediaRatingChangedEvent.eventName)
  async handleRatingChanged(event: UserMediaRatingChangedEvent): Promise<void> {
    await this.recalculate([event.mediaItemId]);
  }

  @OnEvent(UserMediaRatingsImportedEvent.eventName)
  async handleRatingsImported(event: UserMediaRatingsImportedEvent): Promise<void> {
    await this.recalculate(event.mediaItemIds);
  }

  private async recalculate(mediaItemIds: readonly string[]): Promise<void> {
    try {
      await this.communityRatingService.recalculate(mediaItemIds);
    } catch (error) {
      this.logger.error({
        message: 'community_ratings.recalculation_failed',
        titles: mediaItemIds.length,
        firstMediaItemId: mediaItemIds[0],
        error_message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
