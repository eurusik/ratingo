'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { markStaleAndResumeFetches } from '@ratingo/web-core/query';
import { NOTIFICATIONS_KEY, patchNotificationThreadMute } from '@/entities/notification';
import { mediaReviewsKey, updateReviewEverywhere } from '@/entities/review';
import { reviewsApi } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';

const MUTE_KEY = ['reviews', 'thread-mute'] as const;
const MUTE_SCOPE = { id: 'thread-mute' };

export interface MutedThread {
  reviewId: string;
  mediaItemId: string;
}

interface MuteChange extends MutedThread {
  isMuted: boolean;
}

function confirmedKey(reviewId: string) {
  return [...MUTE_KEY, 'confirmed', reviewId] as const;
}

export function useThreadMute(): (thread: MutedThread, isMuted: boolean) => void {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();

  const show = async ({ reviewId, mediaItemId, isMuted }: MuteChange) => {
    await Promise.all([
      patchNotificationThreadMute(queryClient, reviewId, isMuted),
      updateReviewEverywhere(queryClient, mediaItemId, reviewId, (review) => ({
        ...review,
        threadMuted: isMuted,
      })),
    ]);
  };
  const isLatestChange = ({ reviewId }: MuteChange) =>
    queryClient.isMutating({
      mutationKey: MUTE_KEY,
      predicate: ({ state }) => (state.variables as MuteChange).reviewId === reviewId,
    }) === 1;
  const confirm = (reviewId: string, isMuted: boolean) =>
    queryClient.setQueryData<boolean>(confirmedKey(reviewId), isMuted);

  const { mutate } = useMutation({
    mutationKey: MUTE_KEY,
    scope: MUTE_SCOPE,
    mutationFn: ({ reviewId, isMuted }: MuteChange) =>
      isMuted ? reviewsApi.mute(reviewId) : reviewsApi.unmute(reviewId),
    onMutate: async (change) => {
      if (isLatestChange(change)) confirm(change.reviewId, !change.isMuted);
      await show(change);
    },
    onSuccess: (_result, { reviewId, isMuted }) => {
      confirm(reviewId, isMuted);
      track('review_interaction', { action: 'mute' });
    },
    onError: async (error, change) => {
      console.error('Muting a thread failed', { ...change, error });
      const confirmed = queryClient.getQueryData<boolean>(confirmedKey(change.reviewId));
      if (confirmed !== undefined && isLatestChange(change)) {
        await show({ ...change, isMuted: confirmed });
      }
      toast.danger(dict.notifications.thread.muteFailed);
    },
    onSettled: (_result, _error, change) => {
      if (!isLatestChange(change)) return;
      markStaleAndResumeFetches(queryClient, mediaReviewsKey(change.mediaItemId));
      markStaleAndResumeFetches(queryClient, NOTIFICATIONS_KEY);
    },
  });

  return useCallback((thread, isMuted) => mutate({ ...thread, isMuted }), [mutate]);
}
