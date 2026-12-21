'use client';

import { useEffect, useRef } from 'react';
import type { Review } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { Sheet } from '@/shared/ui';
import { useLastShown } from '@/widgets/media-reviews/lib/use-last-shown';
import { useThread } from '@/widgets/media-reviews/model/thread/use-thread';
import { useReviewsActions } from '../reviews-context';
import { ReplyComposer } from './reply-composer';
import { ReplyThread } from './reply-thread';

interface OpenedThreadSheetProps {
  review: Review;
  isOpen: boolean;
  onClose: () => void;
}

function OpenedThreadSheet({ review, isOpen, onClose }: OpenedThreadSheetProps) {
  const { dict, locale } = useTranslation();
  const { media, threadFocus } = useReviewsActions();
  const thread = useThread(review.id, media.mediaItemId, threadFocus);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { target, clearTarget, outbox } = thread;

  useEffect(() => {
    if (target) inputRef.current?.focus();
  }, [target]);

  const close = () => {
    clearTarget();
    onClose();
  };

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={interpolate(dict.reviews.replies.title, {
        count: review.repliesCount.toLocaleString(locale),
      })}
      size="full"
      footer={
        <div className="w-full">
          <ReplyComposer
            review={review}
            target={target}
            inputRef={inputRef}
            onSend={outbox.send}
            onCancelTarget={clearTarget}
          />
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="line-clamp-2 text-sm wrap-anywhere text-muted">
          <b className="font-semibold text-foreground/85">{review.author.username}:</b>{' '}
          {review.hasSpoiler ? dict.reviews.card.spoilerHidden : review.content}
        </p>
        <ReplyThread review={review} thread={thread} />
      </div>
    </Sheet>
  );
}

export function ThreadSheet({ review, onClose }: { review: Review | null; onClose: () => void }) {
  const shown = useLastShown(review);
  if (!shown) return null;
  return (
    <OpenedThreadSheet key={shown.id} review={shown} isOpen={review !== null} onClose={onClose} />
  );
}
