'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { repliesKey } from '@/entities/review';
import { reviewsApi } from '@/shared/api';
import { useIds } from '@/widgets/media-reviews/lib/id-set';
import { repliesBeingDeleted } from '../review-visibility';
import { toReplyThread, withoutReplies } from './reply-thread';

export function useReplies(reviewId: string) {
  const { user, isLoading } = useAuth();
  const deleting = useIds(repliesBeingDeleted);
  const query = useQuery({
    queryKey: repliesKey(reviewId, user?.id ?? null),
    queryFn: () => reviewsApi.listReplies(reviewId),
    enabled: !isLoading,
  });
  const branches = useMemo(
    () => withoutReplies(toReplyThread(query.data ?? []), deleting),
    [query.data, deleting],
  );
  return { query, branches };
}
