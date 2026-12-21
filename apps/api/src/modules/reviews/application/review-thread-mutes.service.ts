import { Inject, Injectable } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions/not-found.exception';

import {
  REVIEW_THREAD_MUTE_REPOSITORY,
  type IReviewThreadMuteRepository,
} from '../domain/repositories/review-thread-mute.repository.interface';
import {
  REVIEW_REPOSITORY,
  type IReviewRepository,
} from '../domain/repositories/review.repository.interface';

@Injectable()
export class ReviewThreadMutesService {
  constructor(
    @Inject(REVIEW_THREAD_MUTE_REPOSITORY)
    private readonly muteRepo: IReviewThreadMuteRepository,
    @Inject(REVIEW_REPOSITORY)
    private readonly reviewRepo: IReviewRepository,
  ) {}

  async mute(userId: string, reviewId: string): Promise<boolean> {
    await this.assertReviewExists(reviewId);
    await this.muteRepo.mute(userId, reviewId);
    return true;
  }

  async unmute(userId: string, reviewId: string): Promise<boolean> {
    await this.assertReviewExists(reviewId);
    await this.muteRepo.unmute(userId, reviewId);
    return false;
  }

  async mutedAmong(viewerId: string | null, reviewIds: string[]): Promise<Set<string>> {
    if (!viewerId) return new Set();
    return this.muteRepo.mutedReviewIds(viewerId, reviewIds);
  }

  private async assertReviewExists(reviewId: string): Promise<void> {
    const review = await this.reviewRepo.findById(reviewId);
    if (!review || review.isDeleted) {
      throw new NotFoundException(ErrorCode.REVIEW_NOT_FOUND, 'Review not found', { reviewId });
    }
  }
}
