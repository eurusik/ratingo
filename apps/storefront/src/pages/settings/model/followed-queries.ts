'use client';

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { SUBSCRIPTIONS_KEY, followedTitlesKey } from '@/entities/subscription';
import { fetchAllPages, subscriptionsApi } from '@/shared/api';
import { pluralize } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { showUndoToast } from '@/shared/lib';
import { groupFollowedTitles, type FollowedTitle } from './followed-titles';

const PAGE_SIZE = 100;
const FOLLOWED_STALE_MS = 60 * 1000;
const SUBSCRIPTION_CONTEXT = 'settings';

async function fetchFollowedTitles(q?: string): Promise<FollowedTitle[]> {
  const subscriptions = await fetchAllPages(PAGE_SIZE, (page) =>
    subscriptionsApi.list({ ...page, q }),
  );
  return groupFollowedTitles(subscriptions);
}

function isSameUser(queryKey: QueryKey, userKey: QueryKey): boolean {
  return userKey.every((part, index) => queryKey[index] === part);
}

export function useFollowedTitles(term?: string) {
  const { user } = useAuth();
  const userKey = followedTitlesKey(user?.id ?? null);

  return useQuery({
    queryKey: term === undefined ? userKey : [...userKey, 'search', term],
    queryFn: () => fetchFollowedTitles(term),
    enabled: user !== null,
    staleTime: FOLLOWED_STALE_MS,
    placeholderData: (previous, previousQuery) =>
      previousQuery && isSameUser(previousQuery.queryKey, userKey) ? previous : undefined,
  });
}

export function useFollowedSummary(): string | undefined {
  const { dict, locale } = useTranslation();
  const { data } = useFollowedTitles();
  if (!data?.length) return undefined;
  return interpolate(pluralize(data.length, dict.my.titleCount, locale), { count: data.length });
}

interface PlacedTitle {
  title: FollowedTitle;
  index: number;
}

function withTitle(titles: FollowedTitle[], { title, index }: PlacedTitle): FollowedTitle[] {
  const rest = titles.filter((known) => known.mediaItemId !== title.mediaItemId);
  return [...rest.slice(0, index), title, ...rest.slice(index)];
}

function withoutTitle(titles: FollowedTitle[], mediaItemId: string): FollowedTitle[] {
  return titles.filter((title) => title.mediaItemId !== mediaItemId);
}

const FOLLOWING_MUTATION_KEY = [...SUBSCRIPTIONS_KEY, 'following'] as const;

function useFollowedCache() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const queryKey = followedTitlesKey(user?.id ?? null);
  return {
    cancel: () => queryClient.cancelQueries({ queryKey }),
    settle: () => {
      const isLastChange = queryClient.isMutating({ mutationKey: FOLLOWING_MUTATION_KEY }) <= 1;
      if (isLastChange) void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
    },
    placeOf: (title: FollowedTitle): PlacedTitle => {
      const titles = queryClient.getQueryData<FollowedTitle[]>(queryKey) ?? [];
      const index = titles.findIndex((known) => known.mediaItemId === title.mediaItemId);
      return { title, index: Math.max(index, 0) };
    },
    restore: (placed: PlacedTitle) =>
      queryClient.setQueryData<FollowedTitle[]>(
        queryKey,
        (titles) => titles && withTitle(titles, placed),
      ),
    removeEverywhere: (mediaItemId: string) =>
      queryClient.setQueriesData<FollowedTitle[]>(
        { queryKey },
        (titles) => titles && withoutTitle(titles, mediaItemId),
      ),
  };
}

async function followAgain({ mediaItemId, triggers }: FollowedTitle): Promise<void> {
  await Promise.all(
    triggers.map((trigger) =>
      subscriptionsApi.subscribe(mediaItemId, trigger, SUBSCRIPTION_CONTEXT),
    ),
  );
}

async function stopFollowing({ mediaItemId, triggers }: FollowedTitle): Promise<void> {
  await Promise.all(
    triggers.map((trigger) =>
      subscriptionsApi.unsubscribe(mediaItemId, trigger, SUBSCRIPTION_CONTEXT),
    ),
  );
}

export function useUnfollowTitle(): (title: FollowedTitle) => void {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications;
  const cache = useFollowedCache();

  const fail = (error: Error, title: FollowedTitle) => {
    console.error('Changing a followed title failed', { title: title.mediaItemId, error });
    toast.danger(copy.unfollowFailed);
  };

  const follow = useMutation({
    mutationKey: FOLLOWING_MUTATION_KEY,
    mutationFn: (placed: PlacedTitle) => followAgain(placed.title),
    onMutate: async (placed) => {
      await cache.cancel();
      cache.restore(placed);
    },
    onError: (error, placed) => {
      cache.removeEverywhere(placed.title.mediaItemId);
      fail(error, placed.title);
    },
    onSettled: cache.settle,
  });

  const unfollow = useMutation({
    mutationKey: FOLLOWING_MUTATION_KEY,
    mutationFn: (title: FollowedTitle) => stopFollowing(title),
    onMutate: async (title) => {
      await cache.cancel();
      const placed = cache.placeOf(title);
      cache.removeEverywhere(title.mediaItemId);
      return placed;
    },
    onSuccess: (_result, title, placed) =>
      showUndoToast({
        key: `settings-unfollow-${title.mediaItemId}`,
        message: interpolate(copy.unfollowed, { title: title.title }),
        undoLabel: copy.undo,
        onUndo: () => follow.mutate(placed),
      }),
    onError: (error, title, placed) => {
      if (placed) cache.restore(placed);
      fail(error, title);
    },
    onSettled: cache.settle,
  });

  return unfollow.mutate;
}
