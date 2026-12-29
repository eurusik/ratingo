'use client';

import { memo, useState } from 'react';
import { Button, Chip } from '@heroui/react';
import { pluralize } from '@ratingo/web-core/lib';
import { MessageCircle } from 'lucide-react';
import { presetForRating } from '@/entities/library';
import { UserCardTrigger } from '@/entities/user';
import type { Review } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { formatCompactCount, formatScore, scoreFromRating } from '@/shared/lib';
import { ReviewAvatar } from './review-avatar';
import { ReviewBody } from './review-body';
import { ReviewMenu } from './review-menu';
import { ReviewTime } from './review-time';
import { isSpoilerHidden, spoilerLabel } from '../model/progress/progress';
import { ProgressBadge } from './progress/progress-badge';
import { ReactionBar } from './reactions/reaction-bar';
import { useReviewsActions } from './reviews-context';
import { InlineThread } from './thread/preloaded-threads';

const MAX_REACTION_CHIPS = 4;
const CARD_ACTION = 'min-h-tap rounded-full px-3 text-sm font-semibold';

function ScoreChip({ rating }: { rating: number }) {
  const { dict, locale } = useTranslation();
  const score = formatScore(locale, scoreFromRating(rating));

  return (
    <Chip
      size="sm"
      variant="soft"
      aria-label={interpolate(dict.reviews.card.score, { score })}
      className="shrink-0 font-extrabold tabular-nums"
    >
      <span aria-hidden>{presetForRating(rating)?.emoji}</span>
      {score}
    </Chip>
  );
}

function repliesLabel(review: Review, isThreadOpen: boolean, dict: Dictionary, locale: Locale) {
  if (isThreadOpen) return dict.reviews.card.hideReplies;
  if (review.repliesCount === 0) return dict.reviews.card.reply;
  return interpolate(pluralize(review.repliesCount, dict.reviews.card.replies, locale), {
    count: formatCompactCount(locale, review.repliesCount),
  });
}

function ReviewCardContent({ review }: { review: Review }) {
  const { dict, locale } = useTranslation();
  const actions = useReviewsActions();
  const [isThreadOpen, setIsThreadOpen] = useState(false);
  const focus = actions.threadFocus?.reviewId === review.id ? actions.threadFocus : null;
  const [followedFocus, setFollowedFocus] = useState<typeof focus>(null);
  if (focus !== followedFocus) {
    setFollowedFocus(focus);
    if (focus) setIsThreadOpen(true);
  }
  const isOwn = review.author.id === actions.viewerId;
  const rating = isOwn ? (actions.ownRating ?? review.rating) : review.rating;
  const showsInlineThread = actions.isDesktop && isThreadOpen;
  const hasThreadButton = !isOwn || review.repliesCount > 0 || showsInlineThread;

  const toggleReplies = () => {
    if (!actions.isDesktop) {
      actions.openThread(review);
      return;
    }
    if (isThreadOpen && focus) actions.forgetThreadFocus();
    setIsThreadOpen(!isThreadOpen);
  };

  const reactionBar = (
    <ReactionBar
      subject={{ type: 'review', id: review.id, reviewId: review.id }}
      state={review}
      isOwnContent={isOwn}
      size="md"
      limit={MAX_REACTION_CHIPS}
    />
  );

  return (
    <article
      aria-label={interpolate(dict.reviews.card.label, { name: review.author.username })}
      className={`flex flex-col gap-2.5 rounded-3xl border p-3.5 md:p-5 ${isOwn ? 'border-accent/35 bg-accent-soft' : 'border-transparent bg-surface'}`}
    >
      <header className="flex items-center gap-2.5">
        <UserCardTrigger
          person={review.author}
          mediaItemId={actions.media.mediaItemId}
          isDecorative
          className="shrink-0 rounded-full"
        >
          <ReviewAvatar username={review.author.username} avatarUrl={review.author.avatarUrl} />
        </UserCardTrigger>
        <div className="@container flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1.5 text-base font-bold">
            <UserCardTrigger
              person={review.author}
              mediaItemId={actions.media.mediaItemId}
              className="min-w-0 truncate rounded hover:underline hover:underline-offset-3"
            >
              {review.author.username}
            </UserCardTrigger>
            {isOwn ? (
              <span className="shrink-0 text-xs font-semibold text-accent">
                {dict.reviews.card.you}
              </span>
            ) : (
              <ProgressBadge progress={review.authorProgress} />
            )}
          </span>
          <span className="text-xs text-muted">
            <ReviewTime date={review.createdAt} />
          </span>
        </div>
        {rating === null ? null : <ScoreChip rating={rating} />}
        <ReviewMenu review={review} isOwn={isOwn} />
      </header>
      <ReviewBody
        key={String(review.hasSpoiler)}
        text={review.content}
        coverLabel={
          !isOwn && review.spoiler && isSpoilerHidden(review.spoiler, actions.viewerProgress)
            ? spoilerLabel(review.spoiler, actions.media.type, dict)
            : null
        }
      />
      {review.reactorsCount > 0 ? <div className="-mx-0.5">{reactionBar}</div> : null}
      <footer className="-mx-1.5 -mb-1 flex items-center justify-between gap-1 border-t border-separator pt-2">
        {isOwn ? (
          <Button
            variant="ghost"
            onPress={() => actions.compose(review)}
            className={`${CARD_ACTION} text-accent`}
          >
            {dict.reviews.card.edit}
          </Button>
        ) : null}
        {hasThreadButton ? (
          <Button
            variant="ghost"
            aria-expanded={actions.isDesktop ? isThreadOpen : undefined}
            aria-haspopup={actions.isDesktop ? undefined : 'dialog'}
            onHoverStart={() => actions.prepareThread(review)}
            onPressStart={() => actions.prepareThread(review)}
            onPress={toggleReplies}
            className={CARD_ACTION}
          >
            <MessageCircle aria-hidden className="size-4.5" />
            {repliesLabel(review, showsInlineThread, dict, locale)}
          </Button>
        ) : null}
        {review.reactorsCount === 0 && !isOwn ? reactionBar : null}
      </footer>
      {showsInlineThread ? <InlineThread review={review} /> : null}
    </article>
  );
}

export const ReviewCard = memo(ReviewCardContent);
