import { act, renderHook } from '@testing-library/react';
import type { Review } from '@/shared/api';
import { useReviewDraft } from './use-review-draft';

const review = { rating: 50, content: 'Sharp writing', hasSpoiler: false } as Review;

const OWNER = { viewerId: 'user-1', mediaItemId: 'andor' };

beforeEach(() => window.sessionStorage.clear());

describe('useReviewDraft rating', () => {
  it('starts from the current own rating, not the one stored on the review', () => {
    const { result } = renderHook(() => useReviewDraft(review, 90, OWNER));

    expect(result.current.rating).toBe(90);
  });

  it('falls back to the review rating when the title has no own rating', () => {
    const { result } = renderHook(() => useReviewDraft(review, null, OWNER));

    expect(result.current.rating).toBe(50);
  });

  it('keeps the rating the user picked in the draft', () => {
    const { result } = renderHook(() => useReviewDraft(review, 90, OWNER));

    act(() => result.current.setRating(70));

    expect(result.current.rating).toBe(70);
  });
});

describe('useReviewDraft after a banner led to another page', () => {
  const openForm = (owner = OWNER) => renderHook(() => useReviewDraft(null, null, owner));

  it('brings the unsent text, rating and spoiler mark back', () => {
    const { result, unmount } = openForm();
    act(() => result.current.setContent('Повільно, але'));
    act(() => result.current.setRating(80));
    act(() => result.current.setHasSpoiler(true));
    unmount();

    expect(openForm().result.current).toMatchObject({
      content: 'Повільно, але',
      rating: 80,
      hasSpoiler: true,
    });
  });

  it('does not keep a rating picked without any text', () => {
    const { result } = openForm();
    act(() => result.current.setRating(60));

    const { result: later } = renderHook(() => useReviewDraft(null, 90, OWNER));
    expect(later.current.rating).toBe(90);
  });

  it('does not show it to another account', () => {
    const { result } = openForm();
    act(() => result.current.setContent('Повільно, але'));

    expect(openForm({ ...OWNER, viewerId: 'user-2' }).result.current.content).toBe('');
  });

  it('starts empty once the review was sent or discarded', () => {
    const { result } = openForm();
    act(() => result.current.setContent('Повільно, але'));
    act(() => result.current.forget());

    expect(openForm().result.current.content).toBe('');
  });
});
