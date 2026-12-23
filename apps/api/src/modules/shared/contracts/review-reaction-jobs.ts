import type { ReactionTarget } from './review-reactions';

export const NOTIFY_REVIEW_REACTION_JOB = 'notify-review-reaction';

export interface NotifyReviewReactionJobData {
  target: ReactionTarget;
  actorId: string;
}

export function buildNotifyReviewReactionJobId(target: ReactionTarget, actorId: string): string {
  return `review-reaction_${target.kind}_${target.id}_${actorId}`;
}
