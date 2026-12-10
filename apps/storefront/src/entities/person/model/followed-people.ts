'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi, type PersonFollow } from '@/shared/api';
import { FOLLOWED_PERSON_IDS_KEY, personFollowKey } from './followed-people-keys';

const FOLLOWS_STALE_MS = 5 * 60 * 1000;

function useFollowedIds<T>(select: (ids: readonly number[]) => T) {
  const { isAuthenticated } = useAuth();
  const { data, isError } = useQuery({
    queryKey: FOLLOWED_PERSON_IDS_KEY,
    queryFn: peopleApi.getFollowedIds,
    enabled: isAuthenticated,
    staleTime: FOLLOWS_STALE_MS,
    select,
  });
  return isAuthenticated ? { data, isError } : { data: undefined, isError: false };
}

export function useIsFollowingPerson(tmdbId: number): boolean {
  const isFollowed = useCallback((ids: readonly number[]) => ids.includes(tmdbId), [tmdbId]);
  return useFollowedIds(isFollowed).data ?? false;
}

const countIds = (ids: readonly number[]) => ids.length;

export function useFollowedPeopleCount(): number | undefined {
  return useFollowedIds(countIds).data;
}

export function useFollowsAnyone(): boolean | undefined {
  const { data, isError } = useFollowedIds(countIds);
  if (isError) return false;
  return data === undefined ? undefined : data > 0;
}

type PersonFollowState =
  | { status: 'loading' }
  | { status: 'failed'; retry: () => void; isRetrying: boolean }
  | { status: 'ready'; follow: PersonFollow };

export function usePersonFollow(tmdbId: number, isEnabled: boolean): PersonFollowState {
  const { isAuthenticated } = useAuth();
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: personFollowKey(tmdbId),
    queryFn: () => peopleApi.getFollow(tmdbId),
    enabled: isAuthenticated && isEnabled,
  });
  const retry = useCallback(() => void refetch(), [refetch]);

  if (data) return { status: 'ready', follow: data };
  if (isPending || (data === null && isFetching)) return { status: 'loading' };
  return { status: 'failed', retry, isRetrying: isFetching };
}
