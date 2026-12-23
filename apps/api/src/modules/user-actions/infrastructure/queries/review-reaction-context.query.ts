import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, exists, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { REACTION_TARGET_KIND, type ReactionTarget } from '@/modules/shared/contracts';
import type { ReactionNotificationContext } from '@/modules/user-actions/domain/entities/review-reaction-notification.entity';
import type { IReviewReactionContextPort } from '@/modules/user-actions/domain/ports/review-reaction-context.port';

@Injectable()
export class ReviewReactionContextQuery implements IReviewReactionContextPort {
  private readonly logger = new Logger(ReviewReactionContextQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findByTarget(target: ReactionTarget): Promise<ReactionNotificationContext | null> {
    return withDbError(
      'find reaction notification context',
      this.logger,
      () =>
        target.kind === REACTION_TARGET_KIND.REVIEW
          ? this.findReview(target.id)
          : this.findReply(target.id),
      { kind: target.kind, targetId: target.id },
    );
  }

  private async findReview(reviewId: string): Promise<ReactionNotificationContext | null> {
    const { reviews, users } = schema;
    const row = firstOrUndefined(
      await this.db
        .select({
          reviewId: reviews.id,
          mediaItemId: reviews.mediaItemId,
          ownerId: users.id,
          threadMuted: this.mutedByOwner(),
          notifyReactions: users.notifyReactions,
        })
        .from(reviews)
        .innerJoin(users, eq(users.id, reviews.userId))
        .where(and(eq(reviews.id, reviewId), eq(reviews.isDeleted, false))),
    );
    if (!row) return null;
    const { notifyReactions, ...context } = row;
    return { ...context, replyId: null, optedOut: !notifyReactions };
  }

  private async findReply(replyId: string): Promise<ReactionNotificationContext | null> {
    const { reviewReplies, reviews, users } = schema;
    const row = firstOrUndefined(
      await this.db
        .select({
          reviewId: reviews.id,
          replyId: reviewReplies.id,
          mediaItemId: reviews.mediaItemId,
          ownerId: users.id,
          threadMuted: this.mutedByOwner(),
          notifyReactions: users.notifyReactions,
        })
        .from(reviewReplies)
        .innerJoin(reviews, eq(reviews.id, reviewReplies.reviewId))
        .innerJoin(users, eq(users.id, reviewReplies.userId))
        .where(
          and(
            eq(reviewReplies.id, replyId),
            eq(reviewReplies.isDeleted, false),
            eq(reviews.isDeleted, false),
          ),
        ),
    );
    if (!row) return null;
    const { notifyReactions, ...context } = row;
    return { ...context, optedOut: !notifyReactions };
  }

  private mutedByOwner() {
    const { reviewThreadMutes, reviews, users } = schema;
    return sql<boolean>`${exists(
      this.db
        .select({ one: sql`1` })
        .from(reviewThreadMutes)
        .where(
          and(eq(reviewThreadMutes.reviewId, reviews.id), eq(reviewThreadMutes.userId, users.id)),
        ),
    )}`;
  }
}
