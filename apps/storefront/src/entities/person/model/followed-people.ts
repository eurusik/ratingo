'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi, type PersonFollow } from '@/shared/api';
import { usePendingFollowChange, type FollowChangeKind } from './follow-changes';
import { FOLLOWED_PERSON_IDS_KEY, personFollowKey } from './followed-people-keys';
import { useIsPeopleCacheOf } from './people-owner';

const FOLLOWS_STALE_MS = 5 * 60 * 1000;

function useCanReadPeople(): boolean {
  const { user, isAuthenticated } = useAuth();
  const isOwnCache = useIsPeopleCacheOf(user?.id ?? null);
  return isAuthenticated && isOwnCache;
}

function isFollowingAfter(change: FollowChangeKind | null): boolean | null {
  if (change === 'follow' || change === 'restore') return true;
  return change === 'unfollow' ? false : null;
}

export function useIsFollowingPerson(tmdbId: number): boolean {
  const canRead = useCanReadPeople();
  const pendingChange = usePendingFollowChange(tmdbId);
  const isFollowed = useCallback((ids: readonly number[]) => ids.includes(tmdbId), [tmdbId]);
  const { data } = useQuery({
    queryKey: FOLLOWED_PERSON_IDS_KEY,
    queryFn: peopleApi.getFollowedIds,
    enabled: canRead,
    staleTime: FOLLOWS_STALE_MS,
    select: isFollowed,
  });
  return canRead && (isFollowingAfter(pendingChange) ?? data ?? false);
}

type PersonFollowState =
  | { status: 'loading' }
  | { status: 'not-following' }
  | { status: 'failed'; retry: () => void; isRetrying: boolean }
  | { status: 'ready'; follow: PersonFollow };

export function usePersonFollow(tmdbId: number, isEnabled: boolean): PersonFollowState {
  const canRead = useCanReadPeople();
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: personFollowKey(tmdbId),
    queryFn: () => peopleApi.getFollow(tmdbId),
    enabled: canRead && isEnabled,
  });
  const pendingChange = usePendingFollowChange(tmdbId);
  const retry = useCallback(() => void refetch(), [refetch]);

  if (!canRead) return { status: 'loading' };
  if (data) return { status: 'ready', follow: data };
  if (data === null) {
    return isFetching || pendingChange ? { status: 'loading' } : { status: 'not-following' };
  }
  if (isPending) return { status: 'loading' };
  return { status: 'failed', retry, isRetrying: isFetching };
}
