import { HttpStatus, Inject, Injectable } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions/app.exception';
import { NotFoundException } from '@/common/exceptions/not-found.exception';

import type { ReactionType } from '../domain/constants/review.constants';
import {
  emptyReactionCounts,
  type ListReactorsQuery,
  type ReactionState,
  type ReactionSummary,
  type ReactionTarget,
  type ReactionTargetKind,
  type ReactorsPage,
} from '../domain/entities/review-reaction.entity';
import {
  REVIEW_REACTION_REPOSITORY,
  type IReviewReactionRepository,
} from '../domain/repositories/review-reaction.repository.interface';
import {
  REVIEW_REPLY_REPOSITORY,
  type IReviewReplyRepository,
} from '../domain/repositories/review-reply.repository.interface';
import {
  REVIEW_REPOSITORY,
  type IReviewRepository,
} from '../domain/repositories/review.repository.interface';

/**
 * Reactions on reviews and replies: toggling, read-side enrichment and the
 * "who reacted" list. Nobody can react to their own review or reply.
 */
@Injectable()
export class ReviewReactionsService {
  constructor(
    @Inject(REVIEW_REACTION_REPOSITORY)
    private readonly reactionRepo: IReviewReactionRepository,
    @Inject(REVIEW_REPOSITORY)
    private readonly reviewRepo: IReviewRepository,
    @Inject(REVIEW_REPLY_REPOSITORY)
    private readonly replyRepo: IReviewReplyRepository,
  ) {}

  async react(
    userId: string,
    target: ReactionTarget,
    reaction: ReactionType,
  ): Promise<ReactionState> {
    await this.assertCanReact(userId, target);
    const summary = await this.reactionRepo.add(target, userId, reaction);
    return this.withMine(summary, userId, target);
  }

  async unreact(
    userId: string,
    target: ReactionTarget,
    reaction: ReactionType,
  ): Promise<ReactionState> {
    await this.findOwnerId(target);
    const summary = await this.reactionRepo.remove(target, userId, reaction);
    return this.withMine(summary, userId, target);
  }

  /**
   * Reaction state of many targets of one kind. `mine` is empty for guests.
   */
  async statesFor(
    kind: ReactionTargetKind,
    ids: string[],
    viewerId: string | null,
  ): Promise<Map<string, ReactionState>> {
    const [summaries, mine] = await Promise.all([
      this.reactionRepo.summariesFor(kind, ids),
      viewerId
        ? this.reactionRepo.mineFor(kind, viewerId, ids)
        : Promise.resolve(new Map<string, ReactionType[]>()),
    ]);

    const result = new Map<string, ReactionState>();
    for (const id of ids) {
      const summary = summaries.get(id);
      result.set(id, {
        counts: summary?.counts ?? emptyReactionCounts(),
        reactorsCount: summary?.reactorsCount ?? 0,
        mine: mine.get(id) ?? [],
      });
    }
    return result;
  }

  /**
   * Reaction state of one existing target as the viewer sees it.
   */
  async stateOf(target: ReactionTarget, viewerId: string | null): Promise<ReactionState> {
    await this.findOwnerId(target);
    const states = await this.statesFor(target.kind, [target.id], viewerId);
    return states.get(target.id) ?? { counts: emptyReactionCounts(), reactorsCount: 0, mine: [] };
  }

  async listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage> {
    await this.findOwnerId(target);
    return this.reactionRepo.listReactors(target, query);
  }

  private async withMine(
    summary: ReactionSummary,
    userId: string,
    target: ReactionTarget,
  ): Promise<ReactionState> {
    const mine = await this.reactionRepo.mineFor(target.kind, userId, [target.id]);
    return { ...summary, mine: mine.get(target.id) ?? [] };
  }

  private async assertCanReact(userId: string, target: ReactionTarget): Promise<void> {
    const ownerId = await this.findOwnerId(target);
    if (ownerId === userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You cannot react to your own review or reply',
        HttpStatus.FORBIDDEN,
        { kind: target.kind, targetId: target.id },
      );
    }
  }

  private async findOwnerId(target: ReactionTarget): Promise<string> {
    if (target.kind === 'review') {
      const review = await this.reviewRepo.findById(target.id);
      if (!review || review.isDeleted) {
        throw new NotFoundException(ErrorCode.REVIEW_NOT_FOUND, 'Review not found', {
          reviewId: target.id,
        });
      }
      return review.userId;
    }

    const reply = await this.replyRepo.findById(target.id);
    if (!reply || reply.isDeleted) {
      throw new NotFoundException(ErrorCode.REPLY_NOT_FOUND, 'Reply not found', {
        replyId: target.id,
      });
    }
    const review = await this.reviewRepo.findById(reply.reviewId);
    if (!review || review.isDeleted) {
      throw new NotFoundException(ErrorCode.REPLY_NOT_FOUND, 'Reply not found', {
        replyId: target.id,
      });
    }
    return reply.userId;
  }
}
