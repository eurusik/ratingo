import type {
  ReplyNotificationContext,
  ReplyPosition,
} from '../entities/review-reply-notification.entity';

export const REVIEW_REPLY_CONTEXT_PORT = Symbol('REVIEW_REPLY_CONTEXT_PORT');

export interface IReviewReplyContextPort {
  findByReply(replyId: string): Promise<ReplyNotificationContext | null>;

  listSince(
    since: Date,
    after: ReplyPosition | null,
    limit: number,
  ): Promise<ReplyNotificationContext[]>;
}
