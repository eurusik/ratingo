'use client';

import { BellOff, Clapperboard } from 'lucide-react';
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
import type { Discussion } from '../model/discussion';
import { notificationTarget } from '../model/notification-target';
import { notificationTime } from '../model/notification-time';
import { ReactionBubble, ReplyBubble } from './discussion-bubble';
import { UnreadDot } from './unread-dot';

const SMALL_POSTER = 'h-11.25 w-7.5 self-center rounded-md';
const AVATAR_PIXELS = 40;
const ANONYMOUS_INITIAL = '?';

function Headline({ discussion }: { discussion: Discussion }) {
  const { dict } = useTranslation();
  const { actor, othersCount, actedAlone, actedTogether } = discussion;
  const name = <b className="max-w-[60%] min-w-0 truncate font-bold">{actor.username}</b>;

  return (
    <span className="flex flex-wrap gap-x-1.5 text-base leading-tight">
      {othersCount === 0 ? (
        <>
          {name} <span>{actedAlone}</span>
        </>
      ) : (
        <>
          {name}{' '}
          <span className="whitespace-nowrap">
            {interpolate(dict.notifications.thread.andOthers, { count: othersCount })}
          </span>{' '}
          <span>{actedTogether}</span>
        </>
      )}
    </span>
  );
}

interface DiscussionRowProps {
  item: NotificationItem;
  discussion: Discussion;
  now: number;
  onOpen: () => void | Promise<void>;
  menu: RowMenu;
}

export function DiscussionRow({ item, discussion, now, onOpen, menu }: DiscussionRowProps) {
  const { dict, locale } = useTranslation();
  const target = notificationTarget(item, dict);
  const { actor, threadMuted } = discussion;
  const isQuiet = item.isRead || threadMuted;

  return (
    <RowWithMenu
      menu={menu}
      title={target.title}
      identity={discussion.about}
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
              'flex min-w-0 flex-1 items-start gap-3 rounded-xl text-foreground no-underline outline-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
              threadMuted && 'opacity-65',
            )}
          >
            <ImageAvatar
              aria-hidden
              name={actor.anonymous ? ANONYMOUS_INITIAL : actor.username}
              src={actor.avatarUrl}
              pixels={AVATAR_PIXELS}
              className="size-10 shrink-0"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Headline discussion={discussion} />
              <span className="flex flex-wrap items-center gap-x-2.5 text-[13px] text-muted">
                {threadMuted ? (
                  <span className="inline-flex items-center gap-1">
                    <BellOff aria-hidden className="size-3.5" />
                    {dict.notifications.thread.muted}
                  </span>
                ) : (
                  <span>{discussion.reason}</span>
                )}{' '}
                <span className="tabular-nums">
                  {notificationTime(item.createdAt, now, locale)}
                </span>
              </span>
              {item.reply ? <ReplyBubble reply={item.reply} isQuiet={isQuiet} /> : null}
              {item.reaction ? <ReactionBubble reaction={item.reaction} isQuiet={isQuiet} /> : null}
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
            <UnreadDot
              isRead={item.isRead}
              className="md:pointer-fine:group-focus-within/row:opacity-0 md:pointer-fine:group-hover/row:opacity-0"
            />
            <span className="has-aria-expanded:opacity-100 md:pointer-coarse:hidden md:pointer-fine:opacity-0 md:pointer-fine:group-focus-within/row:opacity-100 md:pointer-fine:group-hover/row:opacity-100">
              {moreButton}
            </span>
          </span>
        </div>
      )}
    </RowWithMenu>
  );
}
