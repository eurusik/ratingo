'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { mediaImportApi, type ImportReview, type ImportTitleCandidate } from '@/shared/api';
import { useDebouncedValue } from '@/shared/lib';
import { useRefreshImportedLibrary } from '../import-queries';

const SEARCH_DELAY_MS = 350;
const IMPORT_QUERIES = ['media-import'] as const;

function importReviewKey(userId: string | null) {
  return [...IMPORT_QUERIES, 'review', userId] as const;
}

export function useImportReview() {
  const { user } = useAuth();
  return useQuery<ImportReview>({
    queryKey: importReviewKey(user?.id ?? null),
    queryFn: () => mediaImportApi.getReview(),
    enabled: Boolean(user),
  });
}

export function reviewCount(review: ImportReview | undefined): number {
  if (!review) return 0;
  return review.missingTitles.length + review.showsWithoutProgress.length;
}

export function useReviewCandidates(itemId: string, query: string) {
  const term = useDebouncedValue(query.trim(), SEARCH_DELAY_MS);
  return useQuery<ImportTitleCandidate[]>({
    queryKey: [...IMPORT_QUERIES, 'candidates', itemId, term || null],
    queryFn: ({ signal }) => mediaImportApi.getCandidates(itemId, term || undefined, signal),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
}

function useReviewMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  const refreshImportedLibrary = useRefreshImportedLibrary();
  return useMutation<TResult, Error, TVariables>({
    mutationFn,
    onSuccess: refreshImportedLibrary,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: IMPORT_QUERIES });
    },
  });
}

export function useMatchReviewItem() {
  return useReviewMutation((variables: { itemId: string; candidate: ImportTitleCandidate }) =>
    mediaImportApi.matchItem(variables.itemId, {
      tmdbId: variables.candidate.tmdbId,
      type: variables.candidate.type,
    }),
  );
}

export function useDismissReviewItem() {
  return useReviewMutation((itemId: string) => mediaImportApi.dismissItem(itemId));
}

export function useMarkShowsWatched() {
  return useReviewMutation((itemIds: readonly string[]) =>
    mediaImportApi.markShowsWatched(itemIds),
  );
}
