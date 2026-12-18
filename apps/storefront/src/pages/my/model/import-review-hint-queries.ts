'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { mediaImportApi, type ImportReviewSummary } from '@/shared/api';

const SUMMARY_STALE_MS = 5 * 60_000;

function reviewSummaryKey(userId: string | null) {
  return ['media-import', 'review', 'summary', userId] as const;
}

export function useImportReviewSummary() {
  const { user } = useAuth();
  return useQuery<ImportReviewSummary>({
    queryKey: reviewSummaryKey(user?.id ?? null),
    queryFn: () => mediaImportApi.getReviewSummary(),
    enabled: Boolean(user),
    staleTime: SUMMARY_STALE_MS,
  });
}

export function useDismissImportReviewHint() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = reviewSummaryKey(user?.id ?? null);
  return useMutation<void, Error, void, { previous: ImportReviewSummary | undefined }>({
    mutationFn: () => mediaImportApi.dismissReviewHint(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ImportReviewSummary>(key);
      if (previous) queryClient.setQueryData(key, { ...previous, hintDismissed: true });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
  });
}
