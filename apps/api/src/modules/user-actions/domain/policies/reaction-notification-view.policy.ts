import { REACTION_TYPE_VALUES, type ReactionType } from '@/modules/shared/contracts';

import {
  toActorView,
  type NotificationActor,
  type NotificationActorView,
} from './notification-actor.policy';
import { replyExcerpt } from './reply-notification-view.policy';

export const NOTIFICATION_REACTIONS_LIMIT = 3;

export interface ReactionNotificationGroup {
  reviewId: string;
  replyId: string | null;
  actorIds: readonly string[];
  threadMuted: boolean;
}

export interface ReactionNotificationSource {
  actor: NotificationActor;
  reactions: ReactionType[];
  replyContent: string | null;
}

export interface ReactionNotificationView {
  reviewId: string;
  replyId: string | null;
  actor: NotificationActorView;
  othersCount: number;
  reactions: ReactionType[];
  excerpt: string | null;
  threadMuted: boolean;
}

export function reactionTargetId(group: { reviewId: string; replyId: string | null }): string {
  return group.replyId ?? group.reviewId;
}

export function topReactions(reactions: readonly ReactionType[]): ReactionType[] {
  const countOf = (type: ReactionType): number =>
    reactions.filter((reaction) => reaction === type).length;
  return REACTION_TYPE_VALUES.filter((type) => countOf(type) > 0)
    .sort((left, right) => countOf(right) - countOf(left))
    .slice(0, NOTIFICATION_REACTIONS_LIMIT);
}

export function toReactionNotificationView(
  group: ReactionNotificationGroup,
  source: ReactionNotificationSource,
): ReactionNotificationView {
  return {
    reviewId: group.reviewId,
    replyId: group.replyId,
    actor: toActorView(source.actor),
    othersCount: new Set([...group.actorIds, source.actor.id]).size - 1,
    reactions: topReactions(source.reactions),
    excerpt: source.replyContent === null ? null : replyExcerpt(source.replyContent, false),
    threadMuted: group.threadMuted,
  };
}
