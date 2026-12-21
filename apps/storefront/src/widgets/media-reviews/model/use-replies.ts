'use client';

import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { refreshMediaReviews, repliesKey, reviewRepliesKey } from '@/entities/review';
import { reviewsApi, type ReplyDraft } from '@/shared/api';
import { track } from '@/shared/lib';
import { toReplyThread } from './reply-thread';

export function useReplyThread(reviewId: string) {
  const { user, isLoading } = useAuth();
  const query = useQuery({
    queryKey: repliesKey(reviewId, user?.id ?? null),
    queryFn: () => reviewsApi.listReplies(reviewId),
    enabled: !isLoading,
  });
  const thread = useMemo(() => toReplyThread(query.data ?? []), [query.data]);
  return { query, thread };
}

export function useSendReply(reviewId: string, mediaItemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: ReplyDraft) => reviewsApi.createReply(reviewId, draft),
    onSuccess: async () => {
      track('review_interaction', { action: 'reply' });
      refreshMediaReviews(queryClient, mediaItemId);
      await queryClient.invalidateQueries({ queryKey: reviewRepliesKey(reviewId) });
    },
    onError: (error) => console.error('Sending a reply failed', { reviewId, error }),
  });
}
