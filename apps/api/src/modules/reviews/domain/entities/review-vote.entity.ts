import type { VoteType } from '../constants/review.constants';

import type { ReactionState } from './review-reaction.entity';

export interface VoteResult {
  action: 'added' | 'removed' | 'unchanged';
  currentVote: VoteType | null;
  state: ReactionState;
}
