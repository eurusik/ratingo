'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { Reply } from 'lucide-react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { isSpoilerHidden, spoilerLabel } from '@/widgets/media-reviews/model/progress/progress';
import type { LiveReply } from '@/widgets/media-reviews/model/thread/reply-thread';
import { glideToCenter } from '@/widgets/media-reviews/lib/glide-to-center';
import { revealInScroller } from '@/widgets/media-reviews/lib/reveal-in-scroller';
import { keepInViewAboveKeyboard } from '@/widgets/media-reviews/lib/keep-in-view-above-keyboard';
import type { Spotlight } from '@/widgets/media-reviews/model/thread/use-thread';
import { ProgressBadge } from '../progress/progress-badge';
import { ReactionBar } from '../reactions/reaction-bar';
import { ReviewBody } from '../review-body';
import { ReviewTime } from '../review-time';
import { useReviewsActions } from '../reviews-context';
import { ReplyRow } from './reply-row';

const REPLY_CHIPS = { phone: 2, desktop: 3 };
const SPOTLIGHT_LOOK = {
  sent: 'motion-safe:animate-rise-in',
  linked: 'animate-reply-highlight rounded-2xl',
};
const TEXT_ACTION = 'min-h-tap rounded-full px-2.5 text-[13px] font-semibold text-muted';

interface ReplyItemProps {
  reply: LiveReply;
  isAnswer: boolean;
  spotlight: Spotlight | null;
  isAnswered: boolean;
  onReply?: () => void;
  onDelete: (replyId: string) => void;
  children?: ReactNode;
}

export function ReplyItem({
  reply,
  isAnswer,
  spotlight,
  isAnswered,
  onReply,
  onDelete,
  children,
}: ReplyItemProps) {
  const { dict } = useTranslation();
  const { viewerId, viewerProgress, isDesktop, media } = useReviewsActions();
  const rowRef = useRef<HTMLDivElement>(null);
  const { author, spoiler } = reply;
  const isOwn = author.id === viewerId;
  const isCovered = !isOwn && spoiler !== null && isSpoilerHidden(spoiler, viewerProgress);

  useEffect(() => {
    if (!spotlight || !rowRef.current) return;
    const row = rowRef.current;
    const isTyping = document.activeElement instanceof HTMLTextAreaElement;
    if (!isTyping) row.focus({ preventScroll: true });
    if (!spotlight.isJustSent) return glideToCenter(row);
    revealInScroller(row);
  }, [spotlight]);

  useEffect(() => {
    if (!isAnswered || isDesktop) return;
    return keepInViewAboveKeyboard(rowRef);
  }, [isAnswered, isDesktop]);

  return (
    <ReplyRow
      ref={rowRef}
      author={author}
      isAnswer={isAnswer}
      className={spotlight ? SPOTLIGHT_LOOK[spotlight.isJustSent ? 'sent' : 'linked'] : undefined}
      meta={
        <>
          {isOwn ? (
            <span className="shrink-0 font-medium text-muted">{dict.reviews.card.you}</span>
          ) : (
            <ProgressBadge progress={reply.authorProgress} />
          )}
          <span className="shrink-0 whitespace-nowrap text-muted">
            <ReviewTime isShort date={reply.createdAt} />
          </span>
        </>
      }
    >
      <ReviewBody
        text={reply.content}
        mention={reply.replyToUsername}
        coverLabel={isCovered ? spoilerLabel(spoiler, media.type, dict) : null}
        lines="reply"
      />
      <div className="-ms-2 -mb-2">
        <ReactionBar
          subject={{ type: 'reply', id: reply.id, reviewId: reply.reviewId }}
          state={reply}
          isOwnContent={isOwn}
          size="sm"
          limit={isDesktop ? REPLY_CHIPS.desktop : REPLY_CHIPS.phone}
          pickerClassName="transition-opacity md:pointer-fine:opacity-0 md:pointer-fine:group-focus-within/reply:opacity-100 md:pointer-fine:group-hover/reply:opacity-100 aria-expanded:opacity-100"
        >
          {onReply && !isOwn ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={onReply}
              aria-label={interpolate(dict.reviews.card.replyTo, { name: author.username })}
              className={cn(TEXT_ACTION, 'min-w-tap')}
            >
              <span className="@max-[18rem]:hidden">{dict.reviews.card.reply}</span>
              <Reply aria-hidden className="hidden size-4 @max-[18rem]:inline" />
            </Button>
          ) : null}
          {isOwn ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={() => onDelete(reply.id)}
              className={TEXT_ACTION}
            >
              {dict.reviews.replies.delete}
            </Button>
          ) : null}
        </ReactionBar>
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </ReplyRow>
  );
}
