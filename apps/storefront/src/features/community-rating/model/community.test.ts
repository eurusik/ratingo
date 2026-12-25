import type { MovieDetails } from '@/shared/api';
import { toCommunity } from './community';

type Stats = NonNullable<MovieDetails['stats']>;
const rater = (userId: string) => ({ userId, username: userId, avatarUrl: null });

describe('toCommunity', () => {
  it('shows the average from two ratings on', () => {
    const stats = { communityAverageRating: 80, communityRatingCount: 2 } as Stats;
    expect(toCommunity(stats)).toEqual({ raters: [], ratingCount: 2, averageScore: 8 });
  });

  it('counts a single rating without calling it an average', () => {
    const stats = { communityAverageRating: 75, communityRatingCount: 1 } as Stats;
    expect(toCommunity(stats)).toEqual({ raters: [], ratingCount: 1, averageScore: undefined });
  });

  it('names at most three raters and never counts fewer people than it knows', () => {
    const recentRaters = ['a', 'b', 'c', 'd'].map(rater);
    const community = toCommunity({ recentRaters, communityRatingCount: 0 } as unknown as Stats);
    expect(community.raters).toHaveLength(3);
    expect(community.ratingCount).toBe(4);
  });

  it('is empty without stats', () => {
    expect(toCommunity(null)).toEqual({ raters: [], ratingCount: 0, averageScore: undefined });
  });
});
