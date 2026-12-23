import type { NotificationItem } from '@/shared/api';
import type { Dictionary } from '@/shared/i18n';

type DiscussionCopy = Dictionary['notifications']['thread'];
type DiscussionReply = NonNullable<NotificationItem['reply']>;
type DiscussionReaction = NonNullable<NotificationItem['reaction']>;

export interface DiscussionThread {
  reviewId: string;
  threadMuted: boolean;
}

export interface Discussion extends DiscussionThread {
  actor: DiscussionReaction['actor'];
  othersCount: number;
  actedAlone: string;
  actedTogether: string;
  reason: string;
  about: string;
}

export function discussionThread(item: NotificationItem): DiscussionThread | null {
  return item.reply ?? item.reaction ?? null;
}

export function withThreadMuted(
  item: NotificationItem,
  reviewId: string,
  threadMuted: boolean,
): NotificationItem {
  if (discussionThread(item)?.reviewId !== reviewId) return item;
  return {
    ...item,
    ...(item.reply && { reply: { ...item.reply, threadMuted } }),
    ...(item.reaction && { reaction: { ...item.reaction, threadMuted } }),
  };
}

function replyDiscussion(reply: DiscussionReply, copy: DiscussionCopy): Discussion {
  return {
    ...reply,
    actedAlone: copy.repliedAlone,
    actedTogether: copy.replied,
    reason: copy.reason[reply.reason],
    about: copy.about[reply.reason],
  };
}

function reactionDiscussion(reaction: DiscussionReaction, copy: DiscussionCopy): Discussion {
  const target = reaction.replyId === null ? 'your_review' : 'your_reply';
  return {
    ...reaction,
    actedAlone: copy.reactedAlone,
    actedTogether: copy.reacted,
    reason: copy.reactedTo[target],
    about: copy.about[target],
  };
}

export function discussionOf(item: NotificationItem, dict: Dictionary): Discussion | null {
  const copy = dict.notifications.thread;
  if (item.reply) return replyDiscussion(item.reply, copy);
  if (item.reaction) return reactionDiscussion(item.reaction, copy);
  return null;
}
