'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FOLLOWED_PEOPLE_KEY,
  FOLLOWED_UPCOMING_KEY,
  MY_PEOPLE_KEY,
  useCanReadPeople,
} from '@/entities/person';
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
  const canRead = useCanReadPeople();
  const query = useQuery({
    queryKey: FOLLOWED_PEOPLE_KEY,
    queryFn: loadFollowed,
    enabled: canRead,
    staleTime: LIST_STALE_MS,
  });
  return canRead ? query : null;
}

export function useFollowedUpcoming() {
  const canRead = useCanReadPeople();
  const query = useQuery({
    queryKey: FOLLOWED_UPCOMING_KEY,
    queryFn: loadUpcoming,
    enabled: canRead,
    staleTime: LIST_STALE_MS,
  });
  return canRead ? query : null;
}

export function useRefreshPeople(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: MY_PEOPLE_KEY }),
    [queryClient],
  );
}
