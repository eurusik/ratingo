'use client';

import { useEffect } from 'react';
import { preloadWhenIdle } from '@/shared/lib';
import { preloadable } from '@/widgets/media-reviews/lib/preloadable';

export const InlineThread = preloadable(() =>
  import('./inline-thread').then((module) => module.InlineThread),
);

export const ThreadSheet = preloadable(() =>
  import('./thread-sheet').then((module) => module.ThreadSheet),
);

export function preloadThread(isDesktop: boolean): void {
  const Thread = isDesktop ? InlineThread : ThreadSheet;
  Thread.preload().catch(() => {});
}

interface ThreadPreloading {
  isLinked: boolean;
  hasReviews: boolean;
  isDesktop: boolean;
}

export function usePreloadedThread({ isLinked, hasReviews, isDesktop }: ThreadPreloading): void {
  useEffect(() => {
    if (isLinked) preloadThread(isDesktop);
  }, [isLinked, isDesktop]);

  useEffect(() => {
    if (!hasReviews) return;
    return preloadWhenIdle(isDesktop ? InlineThread.preload : ThreadSheet.preload);
  }, [hasReviews, isDesktop]);
}
