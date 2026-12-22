'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { mediaReviewsKey } from '@/entities/review';
import { reviewsApi, type Review } from '@/shared/api';

interface FocusedReview {
  review: Review | null;
  isGone: boolean;
  isError: boolean;
  retry: () => void;
}

export function useFocusedReview(
  mediaItemId: string,
  reviewId: string | null,
  isListed: boolean,
): FocusedReview {
  const { user, isLoading } = useAuth();
  const isNeeded = reviewId !== null && !isListed && !isLoading;
  const { data, isLoadingError, refetch } = useQuery({
    queryKey: [...mediaReviewsKey(mediaItemId), 'focused', reviewId, user?.id ?? null],
    queryFn: () => reviewsApi.findById(reviewId ?? ''),
    enabled: isNeeded,
  });
  return {
    review: isNeeded ? (data ?? null) : null,
    isGone: isNeeded && data === null,
    isError: isNeeded && isLoadingError,
    retry: () => void refetch(),
  };
}
