import fc from 'fast-check';
import type { ViewerMark, WatchState } from '@/shared/api';
import { viewerMarkOf, watchStatusOf, type WatchStatus } from './viewer-mark';

jest.mock('@/shared/api', () => ({ libraryApi: { getViewerMarks: jest.fn() } }));

const STATES: (WatchState | null)[] = [
  'planned',
  'watching',
  'paused',
  'dropped',
  'caught_up',
  'completed',
  null,
];

const ratingArbitrary = fc.option(fc.integer({ min: 0, max: 100 }), { nil: null });

describe('watchStatusOf', () => {
  it.each<[WatchState | null, WatchStatus]>([
    ['planned', 'none'],
    ['watching', 'watching'],
    ['paused', 'none'],
    ['dropped', 'none'],
    ['caught_up', 'watched'],
    ['completed', 'watched'],
    [null, 'none'],
  ])('reads a show in the %s state as %s whatever its rating', (state, status) => {
    fc.assert(
      fc.property(ratingArbitrary, (rating) => {
        expect(watchStatusOf({ rating, state }, 'show')).toBe(status);
      }),
    );
  });

  it('counts a movie as watched exactly when it is completed or rated', () => {
    fc.assert(
      fc.property(ratingArbitrary, fc.constantFrom(...STATES), (rating, state) => {
        const isWatched = state === 'completed' || rating !== null;
        expect(watchStatusOf({ rating, state }, 'movie')).toBe(isWatched ? 'watched' : 'none');
      }),
    );
  });
});

describe('viewerMarkOf', () => {
  it('has no mark without a state', () => {
    expect(viewerMarkOf(null)).toEqual<ViewerMark>({
      rating: null,
      state: null,
      rewatch: null,
    });
  });

  it('keeps the rating, the state and the rewatch', () => {
    const rewatch = { viewingId: 'second', number: 2 };
    expect(viewerMarkOf({ rating: 80, state: 'watching', rewatch })).toEqual<ViewerMark>({
      rating: 80,
      state: 'watching',
      rewatch,
    });
  });
});
