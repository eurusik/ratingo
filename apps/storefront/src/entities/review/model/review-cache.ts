import type { InfiniteData, Query, QueryClient } from '@tanstack/react-query';
import { interruptFetches } from '@ratingo/web-core/query';
import type { Review, ReviewPage, ReviewReply } from '@/shared/api';
import { mediaReviewsKey, reviewRepliesKey } from './review-keys';

type CachedReviews = Review | ReviewPage | InfiniteData<ReviewPage> | null | undefined;
type ReviewUpdate = (review: Review) => Review;

function isInfinite(data: object): data is InfiniteData<ReviewPage> {
  return 'pages' in data;
}

function isPage(data: object): data is ReviewPage {
  return 'reviews' in data;
}

function updatePage(page: ReviewPage, reviewId: string, update: ReviewUpdate): ReviewPage {
  return {
    ...page,
    reviews: page.reviews.map((review) => (review.id === reviewId ? update(review) : review)),
  };
}

export function updateCachedReview(
  data: CachedReviews,
  reviewId: string,
  update: ReviewUpdate,
): CachedReviews {
  if (!data) return data;
  if (isInfinite(data)) {
    return { ...data, pages: data.pages.map((page) => updatePage(page, reviewId, update)) };
  }
  if (isPage(data)) return updatePage(data, reviewId, update);
  return data.id === reviewId ? update(data) : data;
}

function hasData(query: Query): boolean {
  return query.state.data !== undefined;
}

export async function updateReviewEverywhere(
  queryClient: QueryClient,
  mediaItemId: string,
  reviewId: string,
  update: ReviewUpdate,
): Promise<void> {
  const filters = { queryKey: mediaReviewsKey(mediaItemId), predicate: hasData };
  await interruptFetches(queryClient, filters);
  queryClient.setQueriesData<CachedReviews>(filters, (data) =>
    updateCachedReview(data, reviewId, update),
  );
}

export async function patchReplyEverywhere(
  queryClient: QueryClient,
  reviewId: string,
  replyId: string,
  update: (reply: ReviewReply) => ReviewReply,
): Promise<void> {
  const filters = { queryKey: reviewRepliesKey(reviewId), predicate: hasData };
  await interruptFetches(queryClient, filters);
  queryClient.setQueriesData<ReviewReply[]>(filters, (replies) =>
    replies?.map((reply) => (reply.id === replyId ? update(reply) : reply)),
  );
}

export function refreshMediaReviewsAndWait(
  queryClient: QueryClient,
  mediaItemId: string,
): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: mediaReviewsKey(mediaItemId) });
}

export function refreshMediaReviews(queryClient: QueryClient, mediaItemId: string): void {
  void refreshMediaReviewsAndWait(queryClient, mediaItemId);
}
