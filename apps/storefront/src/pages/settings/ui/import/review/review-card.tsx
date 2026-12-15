'use client';

import { useId, type ReactNode } from 'react';
import type { ImportReview } from '@/shared/api';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';

export function useReviewSummary(review: ImportReview): string {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.review;
  const missing = formatCount(review.missingTitles.length, copy.titlesIn, locale);
  const shows = formatCount(review.showsWithoutProgress.length, copy.inShows, locale);
  if (review.missingTitles.length === 0) return interpolate(copy.card.shows, { shows });
  if (review.showsWithoutProgress.length === 0) return interpolate(copy.card.missing, { missing });
  return interpolate(copy.card.both, { missing, shows });
}

interface ReviewCardProps {
  review: ImportReview;
  count: number;
  action?: ReactNode;
}

export function ReviewCard({ review, count, action }: ReviewCardProps) {
  const { dict } = useTranslation();
  const titleId = useId();
  const summary = useReviewSummary(review);

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-1.5 rounded-[20px] bg-surface p-4 md:px-5 md:py-4.5"
    >
      <div className="flex items-baseline gap-2">
        <h2 id={titleId} className="min-w-0 flex-1 text-base font-bold">
          {dict.settings.import.review.card.title}
        </h2>
        <span className="text-[13px] text-muted tabular-nums md:text-sm">{count}</span>
      </div>
      <p className="text-[13px] leading-snug text-muted md:text-sm">{summary}</p>
      {action ? <div className="mt-1 flex gap-2">{action}</div> : null}
    </section>
  );
}
