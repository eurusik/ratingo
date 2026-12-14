'use client';

import { useDebouncedValue } from './debounced-value';

export const SEARCH_DEBOUNCE_MS = 300;

export function useSearchTerm(query: string): string | undefined {
  const term = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);
  return term === '' ? undefined : term;
}
