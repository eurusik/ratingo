'use client';

import { useState } from 'react';
import type { ImportReview } from '@/shared/api';
import { changeStep } from '@/shared/lib';
import {
  currentStep,
  pendingShows,
  queueSize,
  reviewedCount,
  reviewQueue,
  SHOWS_INTRO,
  type ReviewQueue,
  type ReviewStep,
} from './review-flow';

export interface ReviewFlow {
  step?: ReviewStep;
  isFinished: boolean;
  total: number;
  reviewed: number;
  later: number;
  pendingShowCount: number;
  resolve: (itemIds: readonly string[]) => void;
  postpone: (itemId: string) => void;
  startShows: () => void;
  revisitLater: () => void;
}

const withAll = (set: ReadonlySet<string>, ids: readonly string[]) => new Set([...set, ...ids]);

export function useReviewFlow(review: ImportReview | undefined): ReviewFlow {
  const [queue, setQueue] = useState<ReviewQueue | null>(null);
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  if (review && queue === null) setQueue(reviewQueue(review));

  const progress = { handled, later };
  const step = queue && review ? currentStep(queue, review, progress) : undefined;

  return {
    step,
    isFinished: queue !== null && review !== undefined && step === undefined,
    total: queue ? queueSize(queue) : 0,
    reviewed: queue ? reviewedCount(queue, progress) : 0,
    later: later.size,
    pendingShowCount: queue && review ? pendingShows(queue, review, progress).length : 0,
    resolve: (itemIds) =>
      changeStep('forward', () => setHandled((current) => withAll(current, itemIds))),
    postpone: (itemId) =>
      changeStep('forward', () => {
        setLater((current) => withAll(current, [itemId]));
        setHandled((current) => withAll(current, [itemId]));
      }),
    startShows: () =>
      changeStep('forward', () => setHandled((current) => withAll(current, [SHOWS_INTRO]))),
    revisitLater: () => {
      setHandled((current) => new Set([...current].filter((id) => !later.has(id))));
      setLater(new Set());
    },
  };
}
