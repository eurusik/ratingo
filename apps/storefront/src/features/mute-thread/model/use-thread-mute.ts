'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { patchNotificationThreadMute } from '@/entities/notification';
import { mediaReviewsKey, updateReviewEverywhere } from '@/entities/review';
import { reviewsApi } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';

const MUTE_SCOPE = { id: 'thread-mute' };

export interface MutedThread {
  reviewId: string;
  mediaItemId: string;
}

interface MuteChange extends MutedThread {
  isMuted: boolean;
}

export function useThreadMute(): (thread: MutedThread, isMuted: boolean) => void {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();

  const show = async ({ reviewId, mediaItemId, isMuted }: MuteChange) => {
    patchNotificationThreadMute(queryClient, reviewId, isMuted);
    await updateReviewEverywhere(queryClient, mediaItemId, reviewId, (review) => ({
      ...review,
      threadMuted: isMuted,
    }));
  };

  const { mutate } = useMutation({
    scope: MUTE_SCOPE,
    mutationFn: ({ reviewId, isMuted }: MuteChange) =>
      isMuted ? reviewsApi.mute(reviewId) : reviewsApi.unmute(reviewId),
    onMutate: show,
    onSuccess: () => track('review_interaction', { action: 'mute' }),
    onError: async (error, change) => {
      console.error('Muting a thread failed', { ...change, error });
      await show({ ...change, isMuted: !change.isMuted });
      toast.danger(dict.notifications.thread.muteFailed);
    },
    onSettled: (_result, _error, { mediaItemId }) => {
      void queryClient.invalidateQueries({
        queryKey: mediaReviewsKey(mediaItemId),
        refetchType: 'none',
      });
    },
  });

  return useCallback((thread, isMuted) => mutate({ ...thread, isMuted }), [mutate]);
}
