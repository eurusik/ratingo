import {
  MAX_REVIEW_TEXT_LENGTH,
  isAtReviewTextLimit,
  isNearReviewTextLimit,
} from './review-limits';

describe('review text limits', () => {
  it('counts as near the limit from 900 of 1000 characters', () => {
    expect(MAX_REVIEW_TEXT_LENGTH).toBe(1000);
    expect(isNearReviewTextLimit(899)).toBe(false);
    expect(isNearReviewTextLimit(900)).toBe(true);
  });

  it('reaches the limit only at the maximum length', () => {
    expect(isAtReviewTextLimit(MAX_REVIEW_TEXT_LENGTH - 1)).toBe(false);
    expect(isAtReviewTextLimit(MAX_REVIEW_TEXT_LENGTH)).toBe(true);
  });
});
