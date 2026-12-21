import type { ReactionType } from '../constants/review.constants';
import type {
  ListReactorsQuery,
  ReactionSummary,
  ReactionTarget,
  ReactorsPage,
} from '../entities/review-reaction.entity';

export const REVIEW_REACTION_REPOSITORY = Symbol('REVIEW_REACTION_REPOSITORY');

export interface IReviewReactionRepository {
  add(target: ReactionTarget, userId: string, reaction: ReactionType): Promise<ReactionSummary>;

  remove(target: ReactionTarget, userId: string, reaction: ReactionType): Promise<ReactionSummary>;

  summariesFor(kind: ReactionTarget['kind'], ids: string[]): Promise<Map<string, ReactionSummary>>;

  mineFor(
    kind: ReactionTarget['kind'],
    userId: string,
    ids: string[],
  ): Promise<Map<string, ReactionType[]>>;

  listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage>;
}
