'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { repliesKey } from '@/entities/review';
import { reviewsApi } from '@/shared/api';
import { useIds } from '@/widgets/media-reviews/lib/id-set';
import { repliesBeingDeleted } from '../review-visibility';
import { toReplyThread, withoutReplies } from './reply-thread';

function repliesQuery(reviewId: string, viewerId: string | null) {
  return {
    queryKey: repliesKey(reviewId, viewerId),
    queryFn: () => reviewsApi.listReplies(reviewId),
  };
}

export function usePrefetchReplies(): (reviewId: string) => void {
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const viewerId = user?.id ?? null;

  return useCallback(
    (reviewId) => {
      if (isLoading) return;
      void queryClient.prefetchQuery(repliesQuery(reviewId, viewerId));
    },
    [queryClient, isLoading, viewerId],
  );
}

export function useEarlyReplies(reviewId: string | null): void {
  const prefetchReplies = usePrefetchReplies();

  useEffect(() => {
    if (reviewId) prefetchReplies(reviewId);
  }, [prefetchReplies, reviewId]);
}

export function useReplies(reviewId: string) {
  const { user, isLoading } = useAuth();
  const deleting = useIds(repliesBeingDeleted);
  const query = useQuery({
    ...repliesQuery(reviewId, user?.id ?? null),
    enabled: !isLoading,
  });
  const branches = useMemo(
    () => withoutReplies(toReplyThread(query.data ?? []), deleting),
    [query.data, deleting],
  );
  return { query, branches };
}
