'use client';

import type { MouseEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { MY_LIST_PARAM } from '@/shared/config';
import { isPlainClick } from '@/shared/lib';
import { libraryListRoute, type MainLibraryList } from './library-lists';

type HistoryMode = 'push' | 'replace';

export function useLibraryListParam(): string | undefined {
  return useSearchParams()?.get(MY_LIST_PARAM) ?? undefined;
}

export function showLibraryList(list: MainLibraryList, mode: HistoryMode): void {
  const href = libraryListRoute(list);
  if (mode === 'replace') {
    window.history.replaceState(null, '', href);
    return;
  }
  window.history.pushState(null, '', href);
  window.scrollTo({ top: 0 });
}

export function showLibraryListOnPlainClick(list: MainLibraryList, mode: HistoryMode) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    showLibraryList(list, mode);
  };
}
