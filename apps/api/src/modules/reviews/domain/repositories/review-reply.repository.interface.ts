import type { ReplySort } from '../constants/review.constants';
import type {
  ReviewReply,
  ReviewReplyWithAuthor,
  CreateReplyInput,
} from '../entities/review-reply.entity';

export const REVIEW_REPLY_REPOSITORY = Symbol('REVIEW_REPLY_REPOSITORY');

/**
 * Repository interface for review replies.
 */
export interface IReviewReplyRepository {
  /**
   * Find replies for a review with author info as a flat list: root replies in
   * `sort` order, each followed by its children oldest first.
   */
  findByReview(reviewId: string, sort: ReplySort): Promise<ReviewReplyWithAuthor[]>;

  /**
   * Find a single reply by ID.
   */
  findById(id: string): Promise<ReviewReply | null>;

  /**
   * Create a new reply and increment the review's replies count atomically.
   */
  create(input: CreateReplyInput): Promise<ReviewReply>;

  /**
   * Soft delete a reply and decrement the review's replies count atomically.
   * Conditional on the reply not being deleted yet.
   *
   * @returns true if this call deleted the reply, false if it was already deleted
   */
  softDelete(id: string): Promise<boolean>;

  /**
   * Count replies for a review (non-deleted).
   */
  countByReview(reviewId: string): Promise<number>;

  /**
   * Get nesting depth of a reply.
   * Returns 0 for top-level replies, 1 for replies to replies.
   */
  getNestingDepth(replyId: string): Promise<number>;
}
