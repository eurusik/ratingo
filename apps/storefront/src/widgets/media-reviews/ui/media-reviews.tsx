'use client';

import { useMemo } from 'react';
import { pluralize } from '@ratingo/web-core/lib';
import { mediaReviewsRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';
import { SectionAllLink, SectionFooterLink } from '@/shared/ui';
import type { ReviewPage } from '@/shared/api';
import type { CommunityScore, ReviewedMedia } from '../model/reviewed-media';
import { TOP_REVIEWS_SHOWN } from '../model/review-queries';
import { topOthers } from '../model/review-order';
import { useMyReview, useTopReviews } from '../model/use-review-lists';
import { ReviewsBoard } from './reviews-board';
import { ReviewsHeading } from './reviews-heading';

interface MediaReviewsProps {
  media: ReviewedMedia;
  community: CommunityScore;
  initialPage: ReviewPage | null;
}

export function MediaReviews({ media, community, initialPage }: MediaReviewsProps) {
  const { dict, locale } = useTranslation();
  const top = useTopReviews(media.mediaItemId, initialPage);
  const listed = top.data?.reviews;
  const { mine } = useMyReview(media.mediaItemId, listed);
  const total = top.data?.total ?? 0;
  const mineId = mine?.id;
  const others = useMemo(() => topOthers(listed ?? [], mineId), [listed, mineId]);
  const hasMore = total > TOP_REVIEWS_SHOWN;
  const allHref = mediaReviewsRoute(media.type, media.slug);

  return (
    <ReviewsBoard
      media={media}
      community={community}
      reviews={others}
      total={total}
      status={top.status}
      onRetry={() => void top.refetch()}
      heading={
        <ReviewsHeading
          total={total}
          trailing={
            hasMore ? (
              <SectionAllLink href={allHref} label={dict.reviews.allLabel}>
                {dict.reviews.all}
              </SectionAllLink>
            ) : null
          }
        />
      }
      footer={
        hasMore ? (
          <SectionFooterLink href={allHref}>
            {interpolate(pluralize(total, dict.reviews.allCount, locale), {
              count: formatCompactCount(locale, total),
            })}
          </SectionFooterLink>
        ) : null
      }
    />
  );
}
