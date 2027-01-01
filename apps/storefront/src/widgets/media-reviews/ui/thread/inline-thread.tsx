'use client';

import type { Review } from '@/shared/api';
import { AppearingReveal } from '@/shared/ui';
import { useThread } from '@/widgets/media-reviews/model/thread/use-thread';
import { useReviewsActions } from '../reviews-context';
import { ReplyComposer } from './reply-composer';
import { ReplyThread } from './reply-thread';

export function InlineThread({ review }: { review: Review }) {
  const { media, threadFocus } = useReviewsActions();
  const thread = useThread(review.id, media.mediaItemId, threadFocus);
  const { target, cancel, outbox } = thread;

  return (
    <AppearingReveal className="flex flex-col gap-5 pt-3">
      <ReplyThread
        review={review}
        thread={thread}
        inlineComposer={
          target ? (
            <ReplyComposer
              key={target.replyId}
              isInline
              review={review}
              target={target}
              onSend={outbox.send}
              onCancelTarget={cancel}
            />
          ) : null
        }
      />
      <ReplyComposer
        review={review}
        target={null}
        onSend={outbox.send}
        onCancelTarget={thread.clearTarget}
      />
    </AppearingReveal>
  );
}
