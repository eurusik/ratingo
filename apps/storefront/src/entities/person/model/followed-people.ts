'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi, type PersonFollow } from '@/shared/api';
import { usePendingMembershipChange } from './follow-changes';
import { FOLLOWED_PERSON_IDS_KEY, personFollowKey } from './followed-people-keys';
import { useIsPeopleCacheOf } from './people-owner';

const FOLLOWS_STALE_MS = 5 * 60 * 1000;

export function useCanReadPeople(): boolean {
  const { user, isAuthenticated } = useAuth();
  const isOwnCache = useIsPeopleCacheOf(user?.id ?? null);
  return isAuthenticated && isOwnCache;
}

function useFollowedIds<T>(select: (ids: readonly number[]) => T) {
  const canRead = useCanReadPeople();
  const { data, isError } = useQuery({
    queryKey: FOLLOWED_PERSON_IDS_KEY,
    queryFn: peopleApi.getFollowedIds,
    enabled: canRead,
    staleTime: FOLLOWS_STALE_MS,
    select,
  });
  return { canRead, data: canRead ? data : undefined, hasFailed: canRead && isError };
}

function isFollowingAfter(change: ReturnType<typeof usePendingMembershipChange>): boolean | null {
  return change === null ? null : change !== 'unfollow';
}

export function useIsFollowingPerson(tmdbId: number): boolean {
  const pendingChange = usePendingMembershipChange(tmdbId);
  const isFollowed = useCallback((ids: readonly number[]) => ids.includes(tmdbId), [tmdbId]);
  const { canRead, data } = useFollowedIds(isFollowed);
  return canRead && (isFollowingAfter(pendingChange) ?? data ?? false);
}

export type FollowingState = 'unknown' | 'following' | 'not-following';

function followingStateOf(isFollowing: boolean): FollowingState {
  return isFollowing ? 'following' : 'not-following';
}

export function useFollowingState(tmdbId: number): FollowingState {
  const { isLoading, isAuthenticated } = useAuth();
  const pendingChange = usePendingMembershipChange(tmdbId);
  const isFollowed = useCallback((ids: readonly number[]) => ids.includes(tmdbId), [tmdbId]);
  const { canRead, data, hasFailed } = useFollowedIds(isFollowed);
  if (isLoading) return 'unknown';
  if (!isAuthenticated) return 'not-following';
  if (!canRead) return 'unknown';
  const afterChange = isFollowingAfter(pendingChange);
  if (afterChange !== null) return followingStateOf(afterChange);
  if (data !== undefined) return followingStateOf(data);
  return hasFailed ? 'not-following' : 'unknown';
}

const countIds = (ids: readonly number[]) => ids.length;

export function useFollowedPeopleCount(): number | undefined {
  return useFollowedIds(countIds).data;
}

export interface FollowedPeopleTally {
  count: number | undefined;
  hasFailed: boolean;
}

export function useFollowedPeopleTally(): FollowedPeopleTally {
  const { data, hasFailed } = useFollowedIds(countIds);
  return { count: data, hasFailed };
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
  const pendingChange = usePendingMembershipChange(tmdbId);
  const retry = useCallback(() => void refetch(), [refetch]);

  if (!canRead) return { status: 'loading' };
  if (data) return { status: 'ready', follow: data };
  if (data === null) {
    return isFetching || pendingChange ? { status: 'loading' } : { status: 'not-following' };
  }
  if (isPending) return { status: 'loading' };
  return { status: 'failed', retry, isRetrying: isFetching };
}
