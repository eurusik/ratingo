'use client';

import { useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import {
  Button,
  Chip,
  CloseButton,
  Form,
  Label,
  TextArea,
  TextField,
  ToggleButton,
} from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { ArrowUp, EyeOff } from 'lucide-react';
import type { ReplyDraft, Review } from '@/shared/api';
import { openAuth } from '@/shared/auth';
import { interpolate, useTranslation } from '@/shared/i18n';
import { MAX_REVIEW_TEXT_LENGTH } from '@/widgets/media-reviews/model/review-limits';
import { useCaretAtEndOnOpen } from '@/widgets/media-reviews/lib/use-caret-at-end-on-open';
import { EMPTY_REPLY, type ReplyText } from '@/widgets/media-reviews/model/thread/reply-drafts';
import { replyIntent } from '@/widgets/media-reviews/model/thread/reply-intent';
import { replyDraftFor, type ReplyTarget } from '@/widgets/media-reviews/model/thread/reply-thread';
import { LengthCounter } from '../length-counter';
import { useReviewsActions } from '../reviews-context';

interface ReplyComposerProps {
  review: Review;
  target: ReplyTarget | null;
  isInline?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  onSend: (draft: ReplyDraft) => void;
  onCancelTarget: () => void;
}

function ReplyTargetChip({ target, onCancel }: { target: ReplyTarget; onCancel: () => void }) {
  const { dict } = useTranslation();

  return (
    <div role="status" className="flex items-center gap-1">
      <Chip size="sm" variant="soft" color="accent">
        {interpolate(dict.reviews.replies.replyingTo, { name: target.username })}
      </Chip>
      <CloseButton
        aria-label={interpolate(dict.reviews.replies.cancelReplyTo, { name: target.username })}
        onPress={onCancel}
        className="size-tap bg-transparent"
      />
    </div>
  );
}

export function ReplyComposer({
  review,
  target,
  isInline = false,
  inputRef,
  onSend,
  onCancelTarget,
}: ReplyComposerProps) {
  const { dict } = useTranslation();
  const { isAuthenticated, user } = useAuth();
  const { media, replyDrafts } = useReviewsActions();
  const formRef = useRef<HTMLFormElement>(null);
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const textRef = inputRef ?? ownRef;
  const draftKey = [user?.id, review.id, isInline ? target?.replyId : null].join(':');
  const [draft, setDraft] = useState(() => replyDrafts.read(draftKey));
  const { content, hasSpoiler } = draft;
  const change = (next: ReplyText) => {
    setDraft(next);
    replyDrafts.save(draftKey, next);
  };
  useCaretAtEndOnOpen(textRef, isInline);
  const copy = dict.reviews.replies;

  if (!isAuthenticated) {
    const signIn = () =>
      openAuth({ intent: replyIntent(media.mediaItemId, review.id, review.author.username, null) });
    return (
      <Button variant="secondary" fullWidth onPress={signIn} className="min-h-tap">
        {copy.signIn}
      </Button>
    );
  }

  const text = content.trim();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text) return;
    onSend(replyDraftFor({ content: text, hasSpoiler }, target));
    change(EMPTY_REPLY);
    if (target) onCancelTarget();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape' && isInline) {
      event.stopPropagation();
      onCancelTarget();
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  const isOwnReview = review.author.id === user?.id;
  const name = target?.username ?? (isOwnReview ? null : review.author.username);

  return (
    <Form ref={formRef} onSubmit={submit} className="flex flex-col gap-1.5">
      {target && !isInline ? <ReplyTargetChip target={target} onCancel={onCancelTarget} /> : null}
      <div className="flex items-end gap-2">
        <TextField
          name="reply"
          value={content}
          onChange={(text) => change({ content: text, hasSpoiler })}
          maxLength={MAX_REVIEW_TEXT_LENGTH}
          autoFocus={isInline}
          className="min-w-0 flex-1"
        >
          <Label className="sr-only">
            {name ? interpolate(copy.label, { name }) : copy.ownLabel}
          </Label>
          <TextArea
            ref={textRef}
            variant="secondary"
            rows={1}
            autoComplete="off"
            onKeyDown={onKeyDown}
            placeholder={name ? interpolate(copy.placeholder, { name }) : copy.ownPlaceholder}
            className="max-h-42 min-h-tap w-full resize-none rounded-[22px] px-4 py-2.5 text-base leading-normal wrap-anywhere [field-sizing:content] sm:text-base"
          />
          <LengthCounter length={content.length} />
        </TextField>
        <Button
          type="submit"
          isIconOnly
          isDisabled={!text}
          aria-label={copy.send}
          className="size-11 shrink-0 rounded-full"
        >
          <ArrowUp aria-hidden className="size-5" />
        </Button>
      </div>
      {isInline || text ? (
        <div className="flex items-center justify-between gap-2">
          <ToggleButton
            variant="ghost"
            size="sm"
            isSelected={hasSpoiler}
            onChange={(isSpoiler) => change({ content, hasSpoiler: isSpoiler })}
            className="min-h-tap gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted data-[selected=true]:bg-warning-soft data-[selected=true]:text-warning"
          >
            <EyeOff aria-hidden className="size-4" />
            {copy.spoiler}
          </ToggleButton>
          {isInline ? (
            <Button
              variant="ghost"
              size="sm"
              onPress={onCancelTarget}
              className="min-h-tap rounded-full px-3 font-semibold text-muted"
            >
              {copy.cancel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Form>
  );
}
