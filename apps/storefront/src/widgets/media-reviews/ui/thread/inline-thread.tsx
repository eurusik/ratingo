'use client';

import type { Review } from '@/shared/api';
import { useThread } from '@/widgets/media-reviews/model/thread/use-thread';
import { useReviewsActions } from '../reviews-context';
import { ReplyComposer } from './reply-composer';
import { ReplyThread } from './reply-thread';

export function InlineThread({ review }: { review: Review }) {
  const { media } = useReviewsActions();
  const thread = useThread(review.id, media.mediaItemId);
  const { target, cancel, outbox } = thread;
  const authorName = review.author.username;

  return (
    <div className="flex flex-col gap-5 pt-3">
      <ReplyThread
        review={review}
        thread={thread}
        inlineComposer={
          target ? (
            <ReplyComposer
              key={target.replyId}
              isInline
              authorName={authorName}
              target={target}
              onSend={outbox.send}
              onCancelTarget={cancel}
            />
          ) : null
        }
      />
      <ReplyComposer
        authorName={authorName}
        target={null}
        onSend={outbox.send}
        onCancelTarget={thread.clearTarget}
      />
    </div>
  );
}
