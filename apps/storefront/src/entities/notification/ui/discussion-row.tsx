'use client';

import { BellOff, Clapperboard, EyeOff } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { NotificationItem } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  ForwardLink,
  ImageAvatar,
  MediaRowPoster,
  ROW_FRAME,
  ROW_HOVER,
  RowWithMenu,
  type RowMenu,
} from '@/shared/ui';
import { notificationTarget } from '../model/notification-target';
import { notificationTime } from '../model/notification-time';
import { UnreadDot } from './unread-dot';

type DiscussionReply = NonNullable<NotificationItem['reply']>;

const SMALL_POSTER = 'h-11.25 w-7.5 self-center rounded-md';
const AVATAR_PIXELS = 40;
const ANONYMOUS_INITIAL = '?';

function Headline({ reply }: { reply: DiscussionReply }) {
  const { dict } = useTranslation();
  const copy = dict.notifications.thread;
  const name = <b className="max-w-[60%] min-w-0 truncate font-bold">{reply.actor.username}</b>;

  return (
    <span className="flex flex-wrap gap-x-1.5 text-base leading-tight">
      {reply.othersCount === 0 ? (
        <>
          <span>{copy.newReplyFrom}</span> {name}
        </>
      ) : (
        <>
          {name}{' '}
          <span className="whitespace-nowrap">
            {interpolate(copy.andOthers, { count: reply.othersCount })}
          </span>{' '}
          <span>{copy.replied}</span>
        </>
      )}
    </span>
  );
}

function Bubble({ reply, isQuiet }: { reply: DiscussionReply; isQuiet: boolean }) {
  const { dict } = useTranslation();
  if (!reply.excerpt && !reply.hasSpoiler) return null;

  return (
    <span
      className={cn(
        'w-fit max-w-full rounded-2xl rounded-ss-md px-3 py-1.5 text-sm leading-snug',
        isQuiet ? 'bg-default/50 text-muted' : 'bg-default text-foreground/90',
      )}
    >
      {reply.excerpt ? (
        <span className="line-clamp-2 wrap-anywhere">{reply.excerpt}</span>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <EyeOff aria-hidden className="size-3.5" />
          {dict.notifications.thread.spoiler}
        </span>
      )}
    </span>
  );
}

interface DiscussionRowProps {
  item: NotificationItem;
  reply: DiscussionReply;
  now: number;
  onOpen: () => void;
  menu: RowMenu;
}

export function DiscussionRow({ item, reply, now, onOpen, menu }: DiscussionRowProps) {
  const { dict, locale } = useTranslation();
  const target = notificationTarget(item, dict);
  const copy = dict.notifications.thread;
  const isQuiet = item.isRead || reply.threadMuted;

  return (
    <RowWithMenu
      menu={menu}
      title={target.title}
      identity={copy.about[reply.reason]}
      imageUrl={target.posterUrl}
    >
      {(moreButton) => (
        <div className={cn(ROW_FRAME, ROW_HOVER, 'group/row')}>
          <ForwardLink
            href={target.href}
            prefetch
            arrivingTitle={target.title}
            onClick={onOpen}
            className={cn(
              'flex min-w-0 flex-1 items-start gap-3 rounded-xl text-foreground no-underline outline-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
              reply.threadMuted && 'opacity-65',
            )}
          >
            <ImageAvatar
              aria-hidden
              name={reply.actor.anonymous ? ANONYMOUS_INITIAL : reply.actor.username}
              src={reply.actor.avatarUrl}
              pixels={AVATAR_PIXELS}
              className="size-10 shrink-0"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Headline reply={reply} />
              <span className="flex flex-wrap items-center gap-x-2.5 text-[13px] text-muted">
                {reply.threadMuted ? (
                  <span className="inline-flex items-center gap-1">
                    <BellOff aria-hidden className="size-3.5" />
                    {copy.muted}
                  </span>
                ) : (
                  <span>{copy.reason[reply.reason]}</span>
                )}{' '}
                <span className="tabular-nums">
                  {notificationTime(item.createdAt, now, locale)}
                </span>
              </span>
              <Bubble reply={reply} isQuiet={isQuiet} />
              <span className="sr-only">
                {target.title}
                {item.isRead ? null : `, ${dict.notifications.unreadItem}`}
              </span>
            </span>
            {target.posterUrl ? (
              <MediaRowPoster imageUrl={target.posterUrl} className={SMALL_POSTER} />
            ) : (
              <span
                aria-hidden
                className={cn(
                  SMALL_POSTER,
                  'flex shrink-0 items-center justify-center bg-default text-muted',
                )}
              >
                <Clapperboard className="size-4" />
              </span>
            )}
          </ForwardLink>
          <span className="grid shrink-0 place-items-center *:col-start-1 *:row-start-1">
            {item.isRead ? null : (
              <UnreadDot className="md:pointer-fine:group-focus-within/row:opacity-0 md:pointer-fine:group-hover/row:opacity-0" />
            )}
            <span className="has-aria-expanded:opacity-100 md:pointer-coarse:hidden md:pointer-fine:opacity-0 md:pointer-fine:group-focus-within/row:opacity-100 md:pointer-fine:group-hover/row:opacity-100">
              {moreButton}
            </span>
          </span>
        </div>
      )}
    </RowWithMenu>
  );
}
