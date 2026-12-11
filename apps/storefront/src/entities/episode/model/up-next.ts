'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi } from '@/shared/api';
import { UP_NEXT_QUERY_KEY } from './watch-cache';

export const UP_NEXT_LIMIT = 10;

const UP_NEXT_STALE_MS = 30 * 1000;

export function useUpNext() {
  const { user, isLoading } = useAuth();
  const userId = user?.id ?? null;
  const query = useQuery({
    queryKey: [...UP_NEXT_QUERY_KEY, userId],
    queryFn: userId ? () => libraryApi.getUpNext(UP_NEXT_LIMIT) : skipToken,
    staleTime: UP_NEXT_STALE_MS,
    refetchOnWindowFocus: true,
  });
  return { ...query, isSignedIn: userId !== null, isResolvingUser: isLoading };
}
