import type { VoteType } from '../constants/review.constants';

import type { ReactionState } from './review-reaction.entity';

/**
 * Result of a legacy vote call, answered from heart reactions.
 */
export interface VoteResult {
  action: 'added' | 'removed' | 'unchanged';
  currentVote: VoteType | null;
  state: ReactionState;
}
