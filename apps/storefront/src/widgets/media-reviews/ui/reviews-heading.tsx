'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';
import { cn } from '@ratingo/web-core/lib';
import { HeadingCount, SUB_PAGE_TITLE } from '@/shared/ui';

export const REVIEWS_HEADING_ID = 'reviews-heading';

export function focusReviewsHeading(): void {
  requestAnimationFrame(() => document.getElementById(REVIEWS_HEADING_ID)?.focus());
}

interface ReviewsHeadingProps {
  total: number;
  level?: 'h1' | 'h2';
  trailing?: ReactNode;
}

export function ReviewsHeading({ total, level = 'h2', trailing }: ReviewsHeadingProps) {
  const { dict, locale } = useTranslation();
  const Heading = level;

  return (
    <div className="flex min-h-tap items-center gap-3">
      <Heading
        id={REVIEWS_HEADING_ID}
        tabIndex={-1}
        className={cn(
          'flex-1 outline-none',
          level === 'h1' ? SUB_PAGE_TITLE : 'text-xl font-extrabold tracking-tight md:text-2xl',
        )}
      >
        {dict.reviews.title}
        {total > 0 ? <HeadingCount>{formatCompactCount(locale, total)}</HeadingCount> : null}
      </Heading>
      {trailing}
    </div>
  );
}
