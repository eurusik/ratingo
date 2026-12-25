import type { MovieDetails, ShowDetails } from '@/shared/api';
import { scoreFromPercent } from '@/shared/lib';

type Stats = MovieDetails['stats'] | ShowDetails['stats'];
type RecentRater = NonNullable<NonNullable<MovieDetails['stats']>['recentRaters']>[number];

export interface Community {
  raters: RecentRater[];
  ratingCount: number;
  averageScore?: number;
}

export const MIN_RATINGS_FOR_AVERAGE = 2;
const SHOWN_RATERS = 3;

export function toCommunity(stats: Stats | undefined): Community {
  const raters = stats?.recentRaters ?? [];
  const counted = stats?.communityRatingCount ?? 0;
  return {
    raters: raters.slice(0, SHOWN_RATERS),
    ratingCount: Math.max(counted, raters.length),
    averageScore:
      counted >= MIN_RATINGS_FOR_AVERAGE
        ? scoreFromPercent(stats?.communityAverageRating)
        : undefined,
  };
}
