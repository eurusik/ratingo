'use client';

import { useCallback } from 'react';
import { useQueryClient, type Query } from '@tanstack/react-query';

export const MODERATION_QUERY_KEY = ['moderation'] as const;

const FIX_CONTEXT_KEY = 'fix-context';

export function fixContextKey(formId: string) {
  return [FIX_CONTEXT_KEY, formId] as const;
}

function mayShowTitles({ queryKey }: Query): boolean {
  return queryKey[0] !== FIX_CONTEXT_KEY;
}

export function useRefreshTexts(): () => void {
  const queryClient = useQueryClient();

  return useCallback(() => {
    void queryClient.invalidateQueries({ predicate: mayShowTitles });
  }, [queryClient]);
}
