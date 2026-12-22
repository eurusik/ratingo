'use client';

import { useCallback, useMemo } from 'react';
import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { useAskAboutReplies } from '@/entities/push-device';
import { refreshMediaReviews, reviewRepliesKey } from '@/entities/review';
import { reviewsApi, type ReplyDraft } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';

const FAILED_REPLY_KEPT_MS = 30 * 60_000;

export interface UnsentReply {
  id: number;
  draft: ReplyDraft;
  hasFailed: boolean;
}

export interface ReplyOutbox {
  unsent: readonly UnsentReply[];
  send: (draft: ReplyDraft) => void;
  retry: (reply: UnsentReply) => void;
  discard: (reply: UnsentReply) => void;
}

export function useReplyOutbox(
  reviewId: string,
  mediaItemId: string,
  onArrived: (replyId: string) => void,
): ReplyOutbox {
  const queryClient = useQueryClient();
  const { dict } = useTranslation();
  const askAboutReplies = useAskAboutReplies();
  const viewerId = useAuth().user?.id ?? null;
  const mutationKey = useMemo(
    () => ['reviews', 'send-reply', reviewId, viewerId],
    [reviewId, viewerId],
  );

  const { mutate } = useMutation({
    mutationKey,
    gcTime: FAILED_REPLY_KEPT_MS,
    mutationFn: (draft: ReplyDraft) => reviewsApi.createReply(reviewId, draft),
    onSuccess: async ({ id }) => {
      track('review_interaction', { action: 'reply' });
      refreshMediaReviews(queryClient, mediaItemId);
      await queryClient.invalidateQueries({ queryKey: reviewRepliesKey(reviewId) });
      onArrived(id);
      askAboutReplies(dict.reviews.replies.sent);
    },
    onError: (error) => {
      console.error('Sending a reply failed', { reviewId, error });
      void queryClient.invalidateQueries({ queryKey: reviewRepliesKey(reviewId) });
    },
  });

  const unsent = useMutationState<UnsentReply>({
    filters: {
      mutationKey,
      predicate: ({ state }) => state.status === 'pending' || state.status === 'error',
    },
    select: ({ mutationId, state }) => ({
      id: mutationId,
      draft: state.variables as ReplyDraft,
      hasFailed: state.status === 'error',
    }),
  });

  const discard = useCallback(
    ({ id }: UnsentReply) => {
      const mutations = queryClient.getMutationCache();
      const failed = mutations.find({
        mutationKey,
        predicate: ({ mutationId }) => mutationId === id,
      });
      if (failed) mutations.remove(failed);
    },
    [queryClient, mutationKey],
  );
  const retry = useCallback(
    (reply: UnsentReply) => {
      discard(reply);
      mutate(reply.draft);
    },
    [discard, mutate],
  );

  return { unsent, send: mutate, retry, discard };
}
