import type { ReactionTarget } from '@/modules/shared/contracts';

import type { ReactionNotificationContext } from '../entities/review-reaction-notification.entity';

export const REVIEW_REACTION_CONTEXT_PORT = Symbol('REVIEW_REACTION_CONTEXT_PORT');

export interface IReviewReactionContextPort {
  findByTarget(target: ReactionTarget): Promise<ReactionNotificationContext | null>;
}
