'use client';

import type { ReactNode } from 'react';
import { EyeOff } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { REACTION_EMOJI } from '@/entities/review/@x/notification';
import type { NotificationItem } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface BubbleProps {
  isQuiet: boolean;
  className?: string;
  children: ReactNode;
}

function Bubble({ isQuiet, className, children }: BubbleProps) {
  return (
    <span
      className={cn(
        'w-fit max-w-full rounded-2xl rounded-ss-md px-3 py-1.5 text-sm leading-snug',
        isQuiet ? 'bg-default/50 text-muted' : 'bg-default text-foreground/90',
        className,
      )}
    >
      {children}
    </span>
  );
}

interface ReplyBubbleProps {
  reply: NonNullable<NotificationItem['reply']>;
  isQuiet: boolean;
}

export function ReplyBubble({ reply, isQuiet }: ReplyBubbleProps) {
  const { dict } = useTranslation();
  if (!reply.excerpt && !reply.hasSpoiler) return null;

  return (
    <Bubble isQuiet={isQuiet}>
      {reply.excerpt ? (
        <span className="line-clamp-2 wrap-anywhere">{reply.excerpt}</span>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <EyeOff aria-hidden className="size-3.5" />
          {dict.notifications.thread.spoiler}
        </span>
      )}
    </Bubble>
  );
}

interface ReactionBubbleProps {
  reaction: NonNullable<NotificationItem['reaction']>;
  isQuiet: boolean;
}

export function ReactionBubble({ reaction, isQuiet }: ReactionBubbleProps) {
  const { dict } = useTranslation();
  const { reactions, excerpt } = reaction;
  if (reactions.length === 0) return null;
  const names = reactions.map((kind) => dict.reviews.reactions.names[kind]).join(', ');

  return (
    <Bubble isQuiet={isQuiet} className="flex items-center gap-2.25">
      <span
        role="img"
        aria-label={names}
        className="flex shrink-0 gap-1.5 text-lg leading-none text-foreground"
      >
        {reactions.map((kind) => (
          <span key={kind}>{REACTION_EMOJI[kind]}</span>
        ))}
      </span>
      {excerpt ? <span className="min-w-0 truncate text-muted">{excerpt}</span> : null}
    </Bubble>
  );
}
