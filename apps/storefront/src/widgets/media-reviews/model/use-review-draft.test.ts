import { act, renderHook } from '@testing-library/react';
import type { Review } from '@/shared/api';
import { useReviewDraft } from './use-review-draft';

const review = { rating: 50, content: 'Sharp writing', hasSpoiler: false } as Review;

describe('useReviewDraft rating', () => {
  it('starts from the current own rating, not the one stored on the review', () => {
    const { result } = renderHook(() => useReviewDraft(review, 90));

    expect(result.current.rating).toBe(90);
  });

  it('falls back to the review rating when the title has no own rating', () => {
    const { result } = renderHook(() => useReviewDraft(review, null));

    expect(result.current.rating).toBe(50);
  });

  it('keeps the rating the user picked in the draft', () => {
    const { result } = renderHook(() => useReviewDraft(review, 90));

    act(() => result.current.setRating(70));

    expect(result.current.rating).toBe(70);
  });
});
