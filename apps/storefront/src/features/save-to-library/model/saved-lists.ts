'use client';

import { useCallback } from 'react';
import { useQueryClient, type Mutation, type QueryClient } from '@tanstack/react-query';
import { LIBRARY_QUERY_KEY, NOT_SAVED } from '@/entities/library';
import { libraryApi, type MediaSaveStatus } from '@/shared/api';
import type { HomeBlock } from '@/shared/lib';
import { planListChanges } from './save-plan';
import { createTitleOrder, type TitleOrder } from './title-order';

export interface SavableMedia {
  mediaItemId: string;
  title: string;
  origin?: HomeBlock;
}

export interface SavedListsChange {
  before: MediaSaveStatus;
  after: MediaSaveStatus;
}

export const SAVED_LISTS_MUTATION_KEY = [...LIBRARY_QUERY_KEY, 'save'] as const;

export async function fetchSaveStatus(
  mediaItemId: string,
  timeout?: number,
): Promise<MediaSaveStatus> {
  const statuses = await libraryApi.getSaveStatuses([mediaItemId], { timeout });
  return statuses[mediaItemId] ?? NOT_SAVED;
}

export async function applyPlan(
  mediaItemId: string,
  before: MediaSaveStatus,
  target: MediaSaveStatus,
): Promise<MediaSaveStatus> {
  let after = before;
  for (const { list, action } of planListChanges(before, target)) {
    after =
      action === 'save'
        ? await libraryApi.save(mediaItemId, list)
        : await libraryApi.unsave(mediaItemId, list);
  }
  return after;
}

export function changedForLater({ before, after }: SavedListsChange): boolean {
  return after.isForLater !== before.isForLater;
}

const titleOrders = new WeakMap<QueryClient, TitleOrder>();

export function titleOrderOf(queryClient: QueryClient): TitleOrder {
  const existing = titleOrders.get(queryClient);
  if (existing) return existing;
  const created = createTitleOrder();
  titleOrders.set(queryClient, created);
  return created;
}

function changesMedia(mediaItemId: string) {
  return (mutation: Mutation<unknown, unknown, unknown>) =>
    (mutation.state.variables as { media: SavableMedia } | undefined)?.media.mediaItemId ===
    mediaItemId;
}

export function useIsLatestChange(): (mediaItemId: string) => boolean {
  const queryClient = useQueryClient();

  return useCallback(
    (mediaItemId) =>
      queryClient.isMutating({
        mutationKey: SAVED_LISTS_MUTATION_KEY,
        predicate: changesMedia(mediaItemId),
      }) <= 1,
    [queryClient],
  );
}
