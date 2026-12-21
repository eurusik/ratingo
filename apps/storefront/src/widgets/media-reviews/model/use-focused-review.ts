'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { mediaReviewsKey } from '@/entities/review';
import { reviewsApi, type Review } from '@/shared/api';

export function useFocusedReview(
  mediaItemId: string,
  reviewId: string | null,
  isListed: boolean,
): { review: Review | null; isGone: boolean } {
  const { user, isLoading } = useAuth();
  const isNeeded = reviewId !== null && !isListed && !isLoading;
  const { data, isError } = useQuery({
    queryKey: [...mediaReviewsKey(mediaItemId), 'focused', reviewId, user?.id ?? null],
    queryFn: () => reviewsApi.getById(reviewId ?? ''),
    enabled: isNeeded,
    retry: false,
  });
  return { review: isNeeded ? (data ?? null) : null, isGone: isNeeded && isError };
}
