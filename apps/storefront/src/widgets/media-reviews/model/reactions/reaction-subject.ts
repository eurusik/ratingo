import type { ReactionTarget } from '@/shared/api';

export interface ReactionSubject extends ReactionTarget {
  reviewId: string;
}
