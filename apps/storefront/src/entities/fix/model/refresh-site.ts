'use client';

import { useCallback } from 'react';
import { useQueryClient, type Query } from '@tanstack/react-query';

const FIX_CONTEXT_KEY = 'fix-context';

export function fixContextKey(formId: string) {
  return [FIX_CONTEXT_KEY, formId] as const;
}

function mayShowFixes({ queryKey }: Query): boolean {
  return queryKey[0] !== FIX_CONTEXT_KEY;
}

export function useRefreshSite(): () => void {
  const queryClient = useQueryClient();

  return useCallback(() => {
    void queryClient.invalidateQueries({ predicate: mayShowFixes });
  }, [queryClient]);
}
