'use client';

import { useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { isReaction, refreshMediaReviews, reviewRepliesKey } from '@/entities/review';
import { reviewsApi, type Review } from '@/shared/api';
import { takePendingIntent, type AuthIntentOf } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import type { ThreadFocus } from './thread/thread-focus';
import type { useMyReview } from './use-review-lists';

type ViewerReview = Pick<ReturnType<typeof useMyReview>, 'mine' | 'isResolving'>;

function useReactionReplay(mediaItemId: string) {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  return useCallback(
    async ({ reviewId, replyId, reaction }: AuthIntentOf<'react'>) => {
      if (!isReaction(reaction)) return;
      const target = replyId
        ? { type: 'reply' as const, id: replyId }
        : { type: 'review' as const, id: reviewId };
      try {
        await reviewsApi.react(target, reaction);
        refreshMediaReviews(queryClient, mediaItemId);
        await queryClient.invalidateQueries({ queryKey: reviewRepliesKey(reviewId) });
      } catch (error) {
        console.error('Reacting after sign-in failed', { ...target, reaction, error });
        toast.danger(dict.reviews.reactions.failed);
      }
    },
    [queryClient, mediaItemId, dict],
  );
}

export function useReplayAfterSignIn(
  mediaItemId: string,
  { mine, isResolving }: ViewerReview,
  openCompose: (editing?: Review) => void,
  focusThread: (focus: ThreadFocus) => void,
): void {
  const { isLoading, isAuthenticated } = useAuth();
  const replayReaction = useReactionReplay(mediaItemId);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isResolving) return;

    const review = takePendingIntent('review');
    if (review?.mediaItemId === mediaItemId) openCompose(mine ?? undefined);

    const reaction = takePendingIntent('react');
    if (reaction?.mediaItemId === mediaItemId) {
      const { reviewId, replyId } = reaction;
      void replayReaction(reaction);
      if (replyId) focusThread({ reviewId, replyId, target: null });
    }

    const reply = takePendingIntent('reply');
    if (reply?.mediaItemId === mediaItemId) {
      const { reviewId, target } = reply;
      focusThread({ reviewId, replyId: target?.replyId ?? null, target });
    }
  }, [
    isLoading,
    isAuthenticated,
    isResolving,
    mediaItemId,
    mine,
    openCompose,
    focusThread,
    replayReaction,
  ]);
}
