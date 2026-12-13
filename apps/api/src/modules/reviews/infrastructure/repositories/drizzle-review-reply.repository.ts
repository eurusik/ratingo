import { Injectable, Inject, Logger } from '@nestjs/common';

import { eq, and, asc, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { reviewReplies, users } from '@/database/schema';
import type { ReplySort } from '@/modules/reviews/domain/constants/review.constants';
import type {
  ReviewReply,
  ReviewReplyWithAuthor,
  CreateReplyInput,
} from '@/modules/reviews/domain/entities/review-reply.entity';
import { orderReplyThread } from '@/modules/reviews/domain/policies/reply-order.policy';
import type { IReviewReplyRepository } from '@/modules/reviews/domain/repositories/review-reply.repository.interface';

type ReplyRow = typeof reviewReplies.$inferSelect;

@Injectable()
export class DrizzleReviewReplyRepository implements IReviewReplyRepository {
  private readonly logger = new Logger(DrizzleReviewReplyRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findByReview(reviewId: string, sort: ReplySort): Promise<ReviewReplyWithAuthor[]> {
    return withDbError(
      'find replies by review',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            reply: reviewReplies,
            authorId: users.id,
            authorUsername: users.username,
            authorAvatarUrl: users.avatarUrl,
            authorIsProfilePublic: users.isProfilePublic,
            authorShowWatchHistory: users.showWatchHistory,
          })
          .from(reviewReplies)
          .innerJoin(users, eq(reviewReplies.userId, users.id))
          .where(and(eq(reviewReplies.reviewId, reviewId), eq(reviewReplies.isDeleted, false)))
          .orderBy(asc(reviewReplies.createdAt), asc(reviewReplies.id));

        const replies = rows.map((row) => ({
          ...this.mapRow(row.reply),
          author: {
            id: row.authorId,
            username: row.authorUsername,
            avatarUrl: row.authorAvatarUrl,
            isProfilePublic: row.authorIsProfilePublic ?? false,
            showWatchHistory: row.authorShowWatchHistory ?? false,
          },
        }));

        return orderReplyThread(replies, sort);
      },
      { reviewId },
    );
  }

  async findById(id: string): Promise<ReviewReply | null> {
    return withDbError(
      'find reply by ID',
      this.logger,
      async () => {
        const row = firstOrUndefined(
          await this.db.select().from(reviewReplies).where(eq(reviewReplies.id, id)).limit(1),
        );

        return row ? this.mapRow(row) : null;
      },
      { id },
    );
  }

  /**
   * Creates a reply and increments the review's replies count in one transaction.
   */
  async create(input: CreateReplyInput): Promise<ReviewReply> {
    return withDbError(
      'create reply',
      this.logger,
      async () => {
        return this.db.transaction(async (tx) => {
          const now = new Date();
          const [reply] = await tx
            .insert(reviewReplies)
            .values({
              reviewId: input.reviewId,
              userId: input.userId,
              parentReplyId: input.parentReplyId ?? null,
              replyToUsername: input.replyToUsername ?? null,
              content: input.content,
              hasSpoiler: input.hasSpoiler,
              authorSeason: input.authorProgress.season,
              authorEpisode: input.authorProgress.episode,
              authorFinished: input.authorProgress.finished,
              createdAt: now,
              updatedAt: now,
            })
            .returning();

          await tx
            .update(schema.reviews)
            .set({
              repliesCount: sql`${schema.reviews.repliesCount} + 1`,
              updatedAt: now,
            })
            .where(eq(schema.reviews.id, input.reviewId));

          return this.mapRow(reply);
        });
      },
      { reviewId: input.reviewId, userId: input.userId },
    );
  }

  /**
   * Soft-deletes a reply and decrements the review's replies count in one transaction.
   * The update is conditional (`is_deleted = false`), so concurrent deletes of the same reply
   * decrement the counter at most once.
   *
   * @returns true if this call deleted the reply, false if it was already deleted/missing
   */
  async softDelete(id: string): Promise<boolean> {
    return withDbError(
      'soft delete reply',
      this.logger,
      async () => {
        return this.db.transaction(async (tx) => {
          const now = new Date();
          const deleted = firstOrUndefined(
            await tx
              .update(reviewReplies)
              .set({ isDeleted: true, updatedAt: now })
              .where(and(eq(reviewReplies.id, id), eq(reviewReplies.isDeleted, false)))
              .returning({ reviewId: reviewReplies.reviewId }),
          );

          if (!deleted) return false;

          await tx
            .update(schema.reviews)
            .set({
              repliesCount: sql`GREATEST(${schema.reviews.repliesCount} - 1, 0)`,
              updatedAt: now,
            })
            .where(eq(schema.reviews.id, deleted.reviewId));

          return true;
        });
      },
      { id },
    );
  }

  async countByReview(reviewId: string): Promise<number> {
    return withDbError(
      'count replies by review',
      this.logger,
      async () => {
        const result = firstOrUndefined(
          await this.db
            .select({ count: sql<number>`count(*)::int` })
            .from(reviewReplies)
            .where(and(eq(reviewReplies.reviewId, reviewId), eq(reviewReplies.isDeleted, false))),
        );

        return result?.count ?? 0;
      },
      { reviewId },
    );
  }

  async getNestingDepth(replyId: string): Promise<number> {
    return withDbError(
      'get reply nesting depth',
      this.logger,
      async () => {
        // Simple depth calculation: check if parent has a parent
        // MAX_REPLIES_DEPTH is 2, so we only need to check 2 levels
        const reply = await this.findById(replyId);
        if (!reply?.parentReplyId) {
          return 0; // Top-level reply
        }

        // Check if parent has a parent (depth 1 means parent is at root level)
        const parent = await this.findById(reply.parentReplyId);
        if (!parent?.parentReplyId) {
          return 1; // Reply to a top-level reply
        }

        // Parent has a parent, so this reply would be at depth 2+
        return 2;
      },
      { replyId },
    );
  }

  private mapRow(row: ReplyRow): ReviewReply {
    return {
      id: row.id,
      reviewId: row.reviewId,
      userId: row.userId,
      parentReplyId: row.parentReplyId,
      replyToUsername: row.replyToUsername,
      content: row.content,
      hasSpoiler: row.hasSpoiler,
      isDeleted: row.isDeleted,
      reactorsCount: row.reactorsCount,
      authorProgress: {
        season: row.authorSeason,
        episode: row.authorEpisode,
        finished: row.authorFinished,
      },
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
