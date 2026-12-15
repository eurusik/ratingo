import type { ImportReview } from '@/shared/api';
import {
  currentStep,
  pendingShows,
  reviewQueue,
  reviewedCount,
  SHOWS_INTRO,
  type ReviewProgress,
} from './review-flow';

const missing = (itemId: string) => ({
  itemId,
  source: 'kinorium',
  title: itemId,
  searchTitle: null,
  year: 2024,
  type: 'show' as const,
  rating: 90,
  state: 'completed' as const,
  episodeCount: 0,
  importedAt: '2026-12-15T10:00:00.000Z',
});

const show = (itemId: string) => ({
  itemId,
  mediaItemId: `media-${itemId}`,
  title: itemId,
  slug: itemId,
  poster: null,
  year: 2022,
  rating: 80,
});

const review: ImportReview = {
  missingTitles: [missing('m1'), missing('m2')],
  showsWithoutProgress: [show('s1'), show('s2')],
};

const progress = (handled: string[] = [], later: string[] = []): ReviewProgress => ({
  handled: new Set(handled),
  later: new Set(later),
});

describe('review flow', () => {
  const queue = reviewQueue(review);

  it('asks about every title it could not find before any show', () => {
    expect(currentStep(queue, review, progress())).toMatchObject({
      kind: 'missing',
      item: { itemId: 'm1' },
      position: 1,
      total: 2,
    });
    expect(currentStep(queue, review, progress(['m1']))).toMatchObject({
      kind: 'missing',
      position: 2,
    });
  });

  it('introduces the shows once, then goes through them one by one', () => {
    expect(currentStep(queue, review, progress(['m1', 'm2']))).toMatchObject({
      kind: 'showsIntro',
      shows: [{ itemId: 's1' }, { itemId: 's2' }],
    });
    expect(currentStep(queue, review, progress(['m1', 'm2', SHOWS_INTRO]))).toMatchObject({
      kind: 'show',
      item: { itemId: 's1' },
    });
  });

  it('skips the intro for a single show', () => {
    const single = { ...review, showsWithoutProgress: [show('s1')] };
    expect(currentStep(reviewQueue(single), single, progress(['m1', 'm2']))).toMatchObject({
      kind: 'show',
    });
  });

  it('keeps its order when an item disappears from the server list', () => {
    const shrunk = { ...review, missingTitles: [missing('m2')] };
    expect(currentStep(queue, shrunk, progress())).toMatchObject({
      item: { itemId: 'm2' },
      position: 2,
    });
  });

  it('ends when everything is handled', () => {
    expect(currentStep(queue, review, progress(['m1', 'm2', 's1', 's2']))).toBeUndefined();
  });

  it('counts later items as not reviewed', () => {
    expect(reviewedCount(queue, progress(['m1', 'm2', 's1'], ['m2']))).toBe(2);
  });

  it('lists the shows still waiting', () => {
    expect(pendingShows(queue, review, progress(['s1'])).map((s) => s.itemId)).toEqual(['s2']);
  });
});
