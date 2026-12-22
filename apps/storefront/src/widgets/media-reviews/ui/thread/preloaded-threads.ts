'use client';

import { useEffect } from 'react';
import { preloadable } from '@/widgets/media-reviews/lib/preloadable';

export const InlineThread = preloadable(() =>
  import('./inline-thread').then((module) => module.InlineThread),
);

export const ThreadSheet = preloadable(() =>
  import('./thread-sheet').then((module) => module.ThreadSheet),
);

export function usePreloadedThread(isExpected: boolean, isDesktop: boolean): void {
  useEffect(() => {
    if (!isExpected) return;
    const Thread = isDesktop ? InlineThread : ThreadSheet;
    Thread.preload().catch(() => {});
  }, [isExpected, isDesktop]);
}
