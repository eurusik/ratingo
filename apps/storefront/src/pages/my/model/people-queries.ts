'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { FOLLOWED_PEOPLE_KEY, FOLLOWED_UPCOMING_KEY, MY_PEOPLE_KEY } from '@/entities/person';
import { fetchAllPages, peopleApi } from '@/shared/api';

const PAGE_SIZE = 100;
const UPCOMING_LIMIT = 20;
const LIST_STALE_MS = 60 * 1000;

const loadFollowed = () => fetchAllPages(PAGE_SIZE, (query) => peopleApi.listFollowed(query));

const loadUpcoming = async () => {
  const page = await peopleApi.getUpcoming({ limit: UPCOMING_LIMIT, offset: 0 });
  return page.data;
};

export function useFollowedPeople() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: FOLLOWED_PEOPLE_KEY,
    queryFn: loadFollowed,
    enabled: isAuthenticated,
    staleTime: LIST_STALE_MS,
  });
}

export function useFollowedUpcoming() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: FOLLOWED_UPCOMING_KEY,
    queryFn: loadUpcoming,
    enabled: isAuthenticated,
    staleTime: LIST_STALE_MS,
  });
}

export function useRefreshPeople(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: MY_PEOPLE_KEY }),
    [queryClient],
  );
}
