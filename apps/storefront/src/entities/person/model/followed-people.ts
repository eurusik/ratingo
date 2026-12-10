'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { fetchAllPages, peopleApi, type FollowedPerson } from '@/shared/api';
import { followedPeopleKey, followedPersonIdsKey } from './followed-people-keys';

const FOLLOWS_STALE_MS = 5 * 60 * 1000;
const FOLLOWED_PAGE_SIZE = 100;

function fetchFollowedPeople(): Promise<FollowedPerson[]> {
  return fetchAllPages(FOLLOWED_PAGE_SIZE, peopleApi.listFollowed);
}

export function useIsFollowingPerson(tmdbId: number): boolean {
  const { user, isAuthenticated } = useAuth();
  const isFollowed = useCallback((ids: readonly number[]) => ids.includes(tmdbId), [tmdbId]);
  const { data } = useQuery({
    queryKey: followedPersonIdsKey(user?.id ?? null),
    queryFn: peopleApi.getFollowedIds,
    enabled: isAuthenticated,
    staleTime: FOLLOWS_STALE_MS,
    select: isFollowed,
  });
  return isAuthenticated && (data ?? false);
}

export interface FollowedPersonState {
  follow: FollowedPerson | null;
  isLoading: boolean;
}

export function useFollowedPerson(tmdbId: number, isEnabled: boolean): FollowedPersonState {
  const { user, isAuthenticated } = useAuth();
  const findPerson = useCallback(
    (people: readonly FollowedPerson[]) =>
      people.find((person) => person.tmdbId === tmdbId) ?? null,
    [tmdbId],
  );
  const { data, isPending, isFetching } = useQuery({
    queryKey: followedPeopleKey(user?.id ?? null),
    queryFn: fetchFollowedPeople,
    enabled: isAuthenticated && isEnabled,
    staleTime: FOLLOWS_STALE_MS,
    select: findPerson,
  });
  const follow = data ?? null;
  return { follow, isLoading: isEnabled && (isPending || (!follow && isFetching)) };
}
