import { Injectable } from '@nestjs/common';

import { REACTION_TYPE, VOTE_TYPE, type VoteType } from '../domain/constants/review.constants';
import { reviewTarget } from '../domain/entities/review-reaction.entity';
import type { VoteResult } from '../domain/entities/review-vote.entity';

import { ReviewReactionsService } from './review-reactions.service';

/**
 * Legacy like/dislike voting, kept for older clients (admin web).
 * A like is the heart reaction. Dislikes no longer exist: a dislike is
 * accepted and changes nothing, and the answer reports the real vote.
 */
@Injectable()
export class ReviewVotesService {
  constructor(private readonly reactions: ReviewReactionsService) {}

  async vote(userId: string, reviewId: string, voteType: VoteType): Promise<VoteResult> {
    const target = reviewTarget(reviewId);

    if (voteType === VOTE_TYPE.DISLIKE) {
      const state = await this.reactions.stateOf(target, userId);
      const currentVote = state.mine.includes(REACTION_TYPE.HEART) ? VOTE_TYPE.LIKE : null;
      return { action: 'unchanged', currentVote, state };
    }

    const state = await this.reactions.react(userId, target, REACTION_TYPE.HEART);
    return { action: 'added', currentVote: VOTE_TYPE.LIKE, state };
  }

  async unvote(userId: string, reviewId: string): Promise<VoteResult> {
    const state = await this.reactions.unreact(userId, reviewTarget(reviewId), REACTION_TYPE.HEART);
    return { action: 'removed', currentVote: null, state };
  }
}
