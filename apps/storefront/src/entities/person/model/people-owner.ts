'use client';

import { useCallback, useLayoutEffect, useSyncExternalStore } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { FOLLOW_MUTATION_KEY } from './follow-changes';
import { MY_PEOPLE_KEY } from './followed-people-keys';

interface CacheOwner {
  userId: string | null | undefined;
  listeners: Set<() => void>;
}

const ownersByClient = new WeakMap<QueryClient, CacheOwner>();

function ownerOf(queryClient: QueryClient): CacheOwner {
  const existing = ownersByClient.get(queryClient);
  if (existing) return existing;
  const created: CacheOwner = { userId: undefined, listeners: new Set() };
  ownersByClient.set(queryClient, created);
  return created;
}

function setOwner(owner: CacheOwner, userId: string | null): void {
  if (owner.userId === userId) return;
  owner.userId = userId;
  owner.listeners.forEach((listener) => listener());
}

function forgetPeople(queryClient: QueryClient): void {
  void queryClient.cancelQueries({ queryKey: MY_PEOPLE_KEY });
  queryClient.removeQueries({ queryKey: MY_PEOPLE_KEY });
  const mutations = queryClient.getMutationCache();
  mutations
    .findAll({ mutationKey: FOLLOW_MUTATION_KEY })
    .forEach((mutation) => mutations.remove(mutation));
}

export function peopleCacheOwner(queryClient: QueryClient): string | null {
  return ownerOf(queryClient).userId ?? null;
}

export function useIsPeopleCacheOf(userId: string | null): boolean {
  const owner = ownerOf(useQueryClient());
  const subscribe = useCallback(
    (listener: () => void) => {
      owner.listeners.add(listener);
      return () => owner.listeners.delete(listener);
    },
    [owner],
  );
  return useSyncExternalStore(
    subscribe,
    () => owner.userId == null || owner.userId === userId,
    () => true,
  );
}

export function useForgetPeopleOnUserChange(): void {
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;

  useLayoutEffect(() => {
    const owner = ownerOf(queryClient);
    if (owner.userId != null && owner.userId !== userId) forgetPeople(queryClient);
    setOwner(owner, userId);
  }, [queryClient, userId]);
}
