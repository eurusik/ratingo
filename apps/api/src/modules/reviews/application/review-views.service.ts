import { Injectable } from '@nestjs/common';

import type { ReplySort } from '../domain/constants/review.constants';
import {
  REACTION_TARGET_KIND,
  toReactionState,
  type ReactionState,
  type ReactionTargetKind,
} from '../domain/entities/review-reaction.entity';
import {
  toReplyView,
  toReviewView,
  type ReplyView,
  type ReviewView,
} from '../domain/read-models/review-view';

import { ReviewReactionsService } from './review-reactions.service';
import { ReviewRepliesService } from './review-replies.service';
import { ReviewThreadMutesService } from './review-thread-mutes.service';
import { ReviewsService, type ListReviewsOptions } from './reviews.service';

@Injectable()
export class ReviewViewsService {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly repliesService: ReviewRepliesService,
    private readonly reactionsService: ReviewReactionsService,
    private readonly mutesService: ReviewThreadMutesService,
  ) {}

  async listForMedia(
    options: ListReviewsOptions,
    viewerId: string | null,
  ): Promise<{ views: ReviewView[]; total: number }> {
    const { reviews, total } = await this.reviewsService.listForMedia(options);
    const ids = reviews.map((review) => review.id);
    const [stateOf, muted] = await Promise.all([
      this.reactionStates(REACTION_TARGET_KIND.REVIEW, ids, viewerId),
      this.mutesService.mutedAmong(viewerId, ids),
    ]);
    return {
      views: reviews.map((review) =>
        toReviewView(review, stateOf(review.id), muted.has(review.id)),
      ),
      total,
    };
  }

  async getReview(reviewId: string, viewerId: string | null): Promise<ReviewView> {
    const review = await this.reviewsService.getById(reviewId);
    const [stateOf, muted] = await Promise.all([
      this.reactionStates(REACTION_TARGET_KIND.REVIEW, [review.id], viewerId),
      this.mutesService.mutedAmong(viewerId, [review.id]),
    ]);
    return toReviewView(review, stateOf(review.id), muted.has(review.id));
  }

  async listReplies(
    reviewId: string,
    sort: ReplySort | undefined,
    viewerId: string | null,
  ): Promise<ReplyView[]> {
    const replies = await this.repliesService.listForReview(reviewId, sort);
    const stateOf = await this.reactionStates(
      REACTION_TARGET_KIND.REPLY,
      replies.filter((reply) => !reply.isDeleted).map((reply) => reply.id),
      viewerId,
    );
    return replies.map((reply) => toReplyView(reply, stateOf(reply.id)));
  }

  private async reactionStates(
    kind: ReactionTargetKind,
    ids: string[],
    viewerId: string | null,
  ): Promise<(id: string) => ReactionState> {
    const states = await this.reactionsService.statesFor(kind, ids, viewerId);
    return (id) => states.get(id) ?? toReactionState();
  }
}
