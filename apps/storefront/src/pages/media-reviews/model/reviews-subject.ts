import type { ReviewedMedia } from '@/widgets/media-reviews';
import { toCommunity, type Community } from '@/features/community-rating';
import type { MediaType, MovieDetails, ShowDetails } from '@/shared/api';

export interface ReviewsSubject {
  media: ReviewedMedia;
  community: Community;
}

export function toReviewsSubject(
  details: MovieDetails | ShowDetails,
  type: MediaType,
): ReviewsSubject {
  return {
    media: { mediaItemId: details.id, type, slug: details.slug, title: details.title },
    community: toCommunity(details.stats),
  };
}
