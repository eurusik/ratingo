import type { ReactionTarget } from '../entities/review-reaction.entity';

export const DISCUSSION_NOTIFIER_PORT = Symbol('DISCUSSION_NOTIFIER_PORT');

export interface IDiscussionNotifierPort {
  replyCreated(replyId: string): Promise<void>;
  reactionAdded(target: ReactionTarget, actorId: string): Promise<void>;
}
