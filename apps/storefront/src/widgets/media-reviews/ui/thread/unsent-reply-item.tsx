'use client';

import { Button } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { CircleAlert, RotateCw } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import type {
  ReplyOutbox,
  UnsentReply,
} from '@/widgets/media-reviews/model/thread/use-reply-outbox';
import { ReviewBody } from '../review-body';
import { ReplyRow } from './reply-row';

interface UnsentReplyItemProps {
  reply: UnsentReply;
  outbox: ReplyOutbox;
}

export function UnsentReplyItem({ reply, outbox }: UnsentReplyItemProps) {
  const { dict } = useTranslation();
  const { user } = useAuth();
  const copy = dict.reviews.replies;
  const { draft, hasFailed } = reply;

  return (
    <ReplyRow
      author={{
        id: user?.id ?? '',
        username: user?.username ?? dict.reviews.card.you,
        avatarUrl: user?.avatarUrl,
        isProfilePublic: false,
      }}
      isAnswer={Boolean(draft.parentReplyId)}
      className="motion-safe:animate-rise-in"
      meta={
        <>
          <span className="shrink-0 font-medium text-muted">{dict.reviews.card.you}</span>
          {hasFailed ? null : <span className="shrink-0 text-muted">{copy.sending}</span>}
        </>
      }
    >
      <div className="opacity-60">
        <ReviewBody
          text={draft.content}
          mention={draft.replyToUsername}
          coverLabel={null}
          lines="reply"
        />
      </div>
      {hasFailed ? (
        <div role="alert" className="flex flex-wrap items-center gap-1">
          <span className="me-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-danger">
            <CircleAlert aria-hidden className="size-4" />
            {copy.notSent}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onPress={() => outbox.retry(reply)}
            className="min-h-tap rounded-full px-3 font-semibold"
          >
            <RotateCw aria-hidden className="size-3.5" />
            {copy.retry}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onPress={() => outbox.discard(reply)}
            className="min-h-tap rounded-full px-3 font-semibold text-muted"
          >
            {copy.delete}
          </Button>
        </div>
      ) : null}
    </ReplyRow>
  );
}
