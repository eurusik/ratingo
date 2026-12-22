import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions/app.exception';
import { NotFoundException } from '@/common/exceptions/not-found.exception';

import type { ReactionType } from '../domain/constants/review.constants';
import {
  REACTION_TARGET_KIND,
  toReactionState,
  type ListReactorsQuery,
  type ReactionState,
  type ReactionTarget,
  type ReactionTargetKind,
  type ReactorsPage,
} from '../domain/entities/review-reaction.entity';
import {
  DISCUSSION_NOTIFIER_PORT,
  type IDiscussionNotifierPort,
} from '../domain/ports/discussion-notifier.port';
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

@Injectable()
export class ReviewReactionsService {
  private readonly logger = new Logger(ReviewReactionsService.name);

  constructor(
    @Inject(REVIEW_REACTION_REPOSITORY)
    private readonly reactionRepo: IReviewReactionRepository,
    @Inject(REVIEW_REPOSITORY)
    private readonly reviewRepo: IReviewRepository,
    @Inject(REVIEW_REPLY_REPOSITORY)
    private readonly replyRepo: IReviewReplyRepository,
    @Inject(DISCUSSION_NOTIFIER_PORT)
    private readonly discussionNotifier: IDiscussionNotifierPort,
  ) {}

  async react(
    userId: string,
    target: ReactionTarget,
    reaction: ReactionType,
  ): Promise<ReactionState> {
    const ownerId = await this.findTargetOwnerId(target);
    if (ownerId === userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You cannot react to your own review or reply',
        HttpStatus.FORBIDDEN,
        { kind: target.kind, targetId: target.id },
      );
    }
    const summary = await this.reactionRepo.add(target, userId, reaction);
    await this.requestNotification(target, userId);
    return toReactionState(summary, await this.mineOn(target, userId));
  }

  async unreact(
    userId: string,
    target: ReactionTarget,
    reaction: ReactionType,
  ): Promise<ReactionState> {
    await this.assertTargetExists(target);
    const summary = await this.reactionRepo.remove(target, userId, reaction);
    return toReactionState(summary, await this.mineOn(target, userId));
  }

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

    return new Map(ids.map((id) => [id, toReactionState(summaries.get(id), mine.get(id))]));
  }

  async stateOf(target: ReactionTarget, viewerId: string | null): Promise<ReactionState> {
    await this.assertTargetExists(target);
    const summaries = await this.reactionRepo.summariesFor(target.kind, [target.id]);
    const mine = viewerId ? await this.mineOn(target, viewerId) : [];
    return toReactionState(summaries.get(target.id), mine);
  }

  async listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage> {
    await this.assertTargetExists(target);
    return this.reactionRepo.listReactors(target, query);
  }

  private async requestNotification(target: ReactionTarget, actorId: string): Promise<void> {
    try {
      await this.discussionNotifier.reactionAdded(target, actorId);
    } catch (error) {
      this.logger.warn({
        message: 'review.reaction.notify_enqueue_failed',
        kind: target.kind,
        targetId: target.id,
        error_message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async mineOn(target: ReactionTarget, userId: string): Promise<ReactionType[]> {
    const mine = await this.reactionRepo.mineFor(target.kind, userId, [target.id]);
    return mine.get(target.id) ?? [];
  }

  private async assertTargetExists(target: ReactionTarget): Promise<void> {
    await this.findTargetOwnerId(target);
  }

  private async findTargetOwnerId(target: ReactionTarget): Promise<string> {
    if (target.kind === REACTION_TARGET_KIND.REVIEW) {
      const review = await this.reviewRepo.findById(target.id);
      if (!review || review.isDeleted) {
        throw new NotFoundException(ErrorCode.REVIEW_NOT_FOUND, 'Review not found', {
          reviewId: target.id,
        });
      }
      return review.userId;
    }

    const reply = await this.replyRepo.findById(target.id);
    const review =
      reply && !reply.isDeleted ? await this.reviewRepo.findById(reply.reviewId) : null;
    if (!reply || !review || review.isDeleted) {
      throw new NotFoundException(ErrorCode.REPLY_NOT_FOUND, 'Reply not found', {
        replyId: target.id,
      });
    }
    return reply.userId;
  }
}
