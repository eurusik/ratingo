import type { ReactionType } from '../constants/review.constants';
import type {
  ListReactorsQuery,
  ReactionSummary,
  ReactionTarget,
  ReactorsPage,
} from '../entities/review-reaction.entity';

export const REVIEW_REACTION_REPOSITORY = Symbol('REVIEW_REACTION_REPOSITORY');

/**
 * Reactions on reviews and replies, one implementation for both targets.
 */
export interface IReviewReactionRepository {
  /**
   * Adds a reaction (idempotent) and recounts the target's distinct reactors
   * in one transaction that locks the target row.
   */
  add(target: ReactionTarget, userId: string, reaction: ReactionType): Promise<ReactionSummary>;

  /**
   * Removes a reaction (idempotent) and recounts, same locking as `add`.
   */
  remove(target: ReactionTarget, userId: string, reaction: ReactionType): Promise<ReactionSummary>;

  /**
   * Reaction counts for many targets of one kind, keyed by target id.
   * Targets without reactions are absent.
   */
  summariesFor(kind: ReactionTarget['kind'], ids: string[]): Promise<Map<string, ReactionSummary>>;

  /**
   * The user's own reactions for many targets of one kind, keyed by target id.
   */
  mineFor(
    kind: ReactionTarget['kind'],
    userId: string,
    ids: string[],
  ): Promise<Map<string, ReactionType[]>>;

  /**
   * People who reacted, newest first, keyset paged.
   */
  listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage>;
}
