import { Injectable } from '@nestjs/common';

import { REACTION_TYPE, VOTE_TYPE, type VoteType } from '../domain/constants/review.constants';
import { reviewTarget } from '../domain/entities/review-reaction.entity';
import { legacyVoteOf, type VoteResult } from '../domain/entities/review-vote.entity';

import { ReviewReactionsService } from './review-reactions.service';

@Injectable()
export class ReviewVotesService {
  constructor(private readonly reactions: ReviewReactionsService) {}

  async vote(userId: string, reviewId: string, voteType: VoteType): Promise<VoteResult> {
    const target = reviewTarget(reviewId);

    if (voteType === VOTE_TYPE.DISLIKE) {
      const state = await this.reactions.stateOf(target, userId);
      return { action: 'unchanged', currentVote: legacyVoteOf(state).currentVote };
    }

    const state = await this.reactions.react(userId, target, REACTION_TYPE.HEART);
    return { action: 'added', currentVote: legacyVoteOf(state).currentVote };
  }

  async unvote(userId: string, reviewId: string): Promise<VoteResult> {
    const state = await this.reactions.unreact(userId, reviewTarget(reviewId), REACTION_TYPE.HEART);
    return { action: 'removed', currentVote: legacyVoteOf(state).currentVote };
  }
}
