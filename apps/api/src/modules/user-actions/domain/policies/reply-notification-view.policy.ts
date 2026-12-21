export const REPLY_NOTIFICATION_REASON = {
  YOUR_REVIEW: 'your_review',
  YOUR_REPLY: 'your_reply',
} as const;

export type ReplyNotificationReason =
  (typeof REPLY_NOTIFICATION_REASON)[keyof typeof REPLY_NOTIFICATION_REASON];

export const REPLY_EXCERPT_LENGTH = 140;

const ELLIPSIS = '…';

export interface ReplyNotificationSource {
  replyId: string;
  reviewId: string;
  content: string;
  hasSpoiler: boolean;
  reviewAuthorId: string;
  actor: {
    id: string;
    username: string;
    avatarUrl: string | null;
    isProfilePublic: boolean;
  };
}

export interface ReplyThreadGroup {
  actorIds: readonly string[];
  firstUnreadReplyId: string | null;
  threadMuted: boolean;
}

export interface ReplyNotificationView {
  reviewId: string;
  replyId: string;
  reason: ReplyNotificationReason;
  actor: {
    id: string;
    username: string | null;
    avatarUrl: string | null;
    anonymous: boolean;
  };
  othersCount: number;
  excerpt: string | null;
  hasSpoiler: boolean;
  firstUnreadReplyId: string | null;
  threadMuted: boolean;
}

export function replyExcerpt(content: string, hasSpoiler: boolean): string | null {
  if (hasSpoiler) return null;
  const text = content.replace(/\s+/g, ' ').trim();
  const chars = Array.from(text);
  if (chars.length <= REPLY_EXCERPT_LENGTH) return text;
  return (
    chars
      .slice(0, REPLY_EXCERPT_LENGTH - 1)
      .join('')
      .trimEnd() + ELLIPSIS
  );
}

export function toReplyNotificationView(
  recipientId: string,
  source: ReplyNotificationSource,
  group: ReplyThreadGroup,
): ReplyNotificationView {
  const anonymous = !source.actor.isProfilePublic;
  const actors = new Set([...group.actorIds, source.actor.id]);
  return {
    reviewId: source.reviewId,
    replyId: source.replyId,
    reason:
      source.reviewAuthorId === recipientId
        ? REPLY_NOTIFICATION_REASON.YOUR_REVIEW
        : REPLY_NOTIFICATION_REASON.YOUR_REPLY,
    actor: {
      id: source.actor.id,
      username: anonymous ? null : source.actor.username,
      avatarUrl: anonymous ? null : source.actor.avatarUrl,
      anonymous,
    },
    othersCount: actors.size - 1,
    excerpt: replyExcerpt(source.content, source.hasSpoiler),
    hasSpoiler: source.hasSpoiler,
    firstUnreadReplyId: group.firstUnreadReplyId,
    threadMuted: group.threadMuted,
  };
}
