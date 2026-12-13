import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import * as schema from '@/database/schema';
import type { ReactionType } from '@/modules/reviews/domain/constants/review.constants';
import {
  REACTION_TARGET_KIND,
  type ReactionTargetKind,
} from '@/modules/reviews/domain/entities/review-reaction.entity';

export type ReactionsDb = PostgresJsDatabase<typeof schema>;
export type ReactionsTx = Parameters<Parameters<ReactionsDb['transaction']>[0]>[0];

export interface ReactionTables {
  reactions: typeof schema.reviewReactions | typeof schema.reviewReplyReactions;
  targetColumn: typeof schema.reviewReactions.reviewId | typeof schema.reviewReplyReactions.replyId;
  target: typeof schema.reviews | typeof schema.reviewReplies;
  notFound: ErrorCode;
  insert: (
    tx: ReactionsTx,
    targetId: string,
    userId: string,
    reaction: ReactionType,
  ) => Promise<unknown>;
}

export const REACTION_TABLES: Record<ReactionTargetKind, ReactionTables> = {
  [REACTION_TARGET_KIND.REVIEW]: {
    reactions: schema.reviewReactions,
    targetColumn: schema.reviewReactions.reviewId,
    target: schema.reviews,
    notFound: ErrorCode.REVIEW_NOT_FOUND,
    insert: (tx, reviewId, userId, reaction) =>
      tx
        .insert(schema.reviewReactions)
        .values({ reviewId, userId, reaction })
        .onConflictDoNothing(),
  },
  [REACTION_TARGET_KIND.REPLY]: {
    reactions: schema.reviewReplyReactions,
    targetColumn: schema.reviewReplyReactions.replyId,
    target: schema.reviewReplies,
    notFound: ErrorCode.REPLY_NOT_FOUND,
    insert: (tx, replyId, userId, reaction) =>
      tx
        .insert(schema.reviewReplyReactions)
        .values({ replyId, userId, reaction })
        .onConflictDoNothing(),
  },
};
