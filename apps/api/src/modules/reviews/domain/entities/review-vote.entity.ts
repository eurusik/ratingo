import { REACTION_TYPE, VOTE_TYPE, type VoteType } from '../constants/review.constants';

import type { ReactionState } from './review-reaction.entity';

export interface VoteResult {
  action: 'added' | 'removed' | 'unchanged';
  currentVote: VoteType | null;
}

export interface LegacyVote {
  likesCount: number;
  dislikesCount: number;
  currentVote: VoteType | null;
}

export function legacyVoteOf(state: ReactionState): LegacyVote {
  return {
    likesCount: state.counts.heart,
    dislikesCount: 0,
    currentVote: state.mine.includes(REACTION_TYPE.HEART) ? VOTE_TYPE.LIKE : null,
  };
}
