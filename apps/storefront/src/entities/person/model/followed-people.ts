'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi, type PersonFollow } from '@/shared/api';
import { usePendingFollowChange } from './follow-changes';
import { FOLLOWED_PERSON_IDS_KEY, personFollowKey } from './followed-people-keys';

const FOLLOWS_STALE_MS = 5 * 60 * 1000;

export function useIsFollowingPerson(tmdbId: number): boolean {
  const { isAuthenticated } = useAuth();
  const isFollowed = useCallback((ids: readonly number[]) => ids.includes(tmdbId), [tmdbId]);
  const { data } = useQuery({
    queryKey: FOLLOWED_PERSON_IDS_KEY,
    queryFn: peopleApi.getFollowedIds,
    enabled: isAuthenticated,
    staleTime: FOLLOWS_STALE_MS,
    select: isFollowed,
  });
  return isAuthenticated && (data ?? false);
}

type PersonFollowState =
  | { status: 'loading' }
  | { status: 'not-following' }
  | { status: 'failed'; retry: () => void; isRetrying: boolean }
  | { status: 'ready'; follow: PersonFollow };

export function usePersonFollow(tmdbId: number, isEnabled: boolean): PersonFollowState {
  const { isAuthenticated } = useAuth();
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: personFollowKey(tmdbId),
    queryFn: () => peopleApi.getFollow(tmdbId),
    enabled: isAuthenticated && isEnabled,
  });
  const pendingChange = usePendingFollowChange(tmdbId);
  const retry = useCallback(() => void refetch(), [refetch]);

  if (data) return { status: 'ready', follow: data };
  if (data === null) {
    return isFetching || pendingChange ? { status: 'loading' } : { status: 'not-following' };
  }
  if (isPending) return { status: 'loading' };
  return { status: 'failed', retry, isRetrying: isFetching };
}
