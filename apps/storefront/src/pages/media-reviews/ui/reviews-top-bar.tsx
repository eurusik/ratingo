'use client';

import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { BackLink } from '@/shared/ui';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ReviewsTopBarFrame, TOP_BAR_SLOT } from './reviews-top-bar-frame';

interface ReviewsTopBarProps {
  title: string;
  backHref: string;
}

export function ReviewsTopBar({ title, backHref }: ReviewsTopBarProps) {
  const { dict } = useTranslation();

  return (
    <ReviewsTopBarFrame
      leading={
        <BackLink
          fallbackHref={backHref}
          aria-label={interpolate(dict.reviews.backToTitle, { title })}
          className={cn(TOP_BAR_SLOT, 'rounded-full text-foreground')}
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
      title={<span className="min-w-0 truncate text-base font-bold">{title}</span>}
    />
  );
}
