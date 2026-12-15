import type { ImportReview, ImportReviewMissingTitle, ImportReviewShow } from '@/shared/api';

export const SHOWS_INTRO = 'shows-intro';

export type ReviewStep =
  | { kind: 'missing'; item: ImportReviewMissingTitle; position: number; total: number }
  | { kind: 'showsIntro'; shows: readonly ImportReviewShow[] }
  | { kind: 'show'; item: ImportReviewShow };

export interface ReviewQueue {
  missingIds: readonly string[];
  showIds: readonly string[];
}

export interface ReviewProgress {
  handled: ReadonlySet<string>;
  later: ReadonlySet<string>;
}

export function reviewQueue(review: ImportReview): ReviewQueue {
  return {
    missingIds: review.missingTitles.map((item) => item.itemId),
    showIds: review.showsWithoutProgress.map((item) => item.itemId),
  };
}

export function queueSize(queue: ReviewQueue): number {
  return queue.missingIds.length + queue.showIds.length;
}

export function pendingShows(
  queue: ReviewQueue,
  review: ImportReview,
  progress: ReviewProgress,
): ImportReviewShow[] {
  const byId = new Map(review.showsWithoutProgress.map((show) => [show.itemId, show]));
  return queue.showIds.flatMap((id) => {
    const show = byId.get(id);
    return show && !progress.handled.has(id) ? [show] : [];
  });
}

export function currentStep(
  queue: ReviewQueue,
  review: ImportReview,
  progress: ReviewProgress,
): ReviewStep | undefined {
  const missing = new Map(review.missingTitles.map((item) => [item.itemId, item]));
  const position = queue.missingIds.findIndex((id) => missing.has(id) && !progress.handled.has(id));
  if (position >= 0) {
    const item = missing.get(queue.missingIds[position])!;
    return { kind: 'missing', item, position: position + 1, total: queue.missingIds.length };
  }

  const shows = pendingShows(queue, review, progress);
  if (shows.length === 0) return undefined;
  if (!progress.handled.has(SHOWS_INTRO) && shows.length > 1) {
    return { kind: 'showsIntro', shows };
  }
  return { kind: 'show', item: shows[0] };
}

export function reviewedCount(queue: ReviewQueue, progress: ReviewProgress): number {
  const ids = [...queue.missingIds, ...queue.showIds];
  return ids.filter((id) => progress.handled.has(id) && !progress.later.has(id)).length;
}
