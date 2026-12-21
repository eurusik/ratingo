'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import {
  mediaReviewsKey,
  patchReplyEverywhere,
  reactorsKey,
  reviewRepliesKey,
  updateReviewEverywhere,
  withReaction,
} from '@/entities/review';
import { reviewsApi, type Reaction, type ReactionState } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';
import type { ReactionSubject } from './reaction-subject';

interface ReactionChange {
  reaction: Reaction;
  isOn: boolean;
}

type ReactionUpdate = <Target extends ReactionState>(target: Target) => Target;

export function useToggleReaction(
  mediaItemId: string,
  subject: ReactionSubject,
): (change: ReactionChange) => void {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const { type, id, reviewId } = subject;
  const mutationKey = ['reviews', 'reaction', type, id];

  const patch = (update: ReactionUpdate) =>
    type === 'review'
      ? updateReviewEverywhere(queryClient, mediaItemId, id, update)
      : patchReplyEverywhere(queryClient, reviewId, id, update);

  const { mutate } = useMutation({
    mutationKey,
    scope: { id: mutationKey.join(':') },
    mutationFn: ({ reaction, isOn }: ReactionChange) =>
      isOn ? reviewsApi.react({ type, id }, reaction) : reviewsApi.unreact({ type, id }, reaction),
    onMutate: ({ reaction, isOn }) => patch((target) => withReaction(target, reaction, isOn)),
    onSuccess: async (state) => {
      track('review_interaction', { action: 'react' });
      const isLatestTap = queryClient.isMutating({ mutationKey }) === 1;
      if (isLatestTap) await patch((target) => ({ ...target, ...state }));
    },
    onError: async (error, { reaction, isOn }) => {
      console.error('Reacting failed', { type, id, reaction, isOn, error });
      await patch((target) => withReaction(target, reaction, !isOn));
      const isRateLimited = (await getApiErrorCode(error)) === ErrorCode.RATE_LIMITED;
      const { tooMany, failed } = dict.reviews.reactions;
      toast.danger(isRateLimited ? tooMany : failed);
    },
    onSettled: () => {
      const listKey = type === 'review' ? mediaReviewsKey(mediaItemId) : reviewRepliesKey(reviewId);
      void queryClient.invalidateQueries({ queryKey: listKey, refetchType: 'none' });
      void queryClient.invalidateQueries({ queryKey: reactorsKey({ type, id }) });
    },
  });

  return useCallback((change) => mutate(change), [mutate]);
}
