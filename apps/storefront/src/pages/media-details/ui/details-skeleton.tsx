import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { TrackingHints } from '@/entities/episode';
import type { MediaType } from '@/shared/api';
import { DETAILS_HERO_BLEED, GlassTopBarSkeleton } from '@/shared/ui';
import { ActionsSkeleton } from './actions-skeleton';
import { DETAILS_HERO_FADE, DETAILS_HERO_GRID, DETAILS_HERO_TEXT } from './details-hero-grid';
import { PendingPoster } from './pending-poster';
import { PendingTitleSkeleton } from './pending-title-skeleton';
import { RouteShowActionsSkeleton } from './route-show-actions-skeleton';

const FACTS_HEIGHT: Record<MediaType, string> = {
  movie: 'h-84',
  show: 'h-50',
};

interface DetailsSkeletonProps {
  label: string;
  type: MediaType;
  trackingHints?: TrackingHints | null;
}

export function DetailsSkeleton({ label, type, trackingHints = null }: DetailsSkeletonProps) {
  return (
    <div role="status" className="flex flex-col gap-7 pb-10 md:gap-10">
      <span className="sr-only">{label}</span>
      <GlassTopBarSkeleton />
      <div className="relative -mt-(--page-top) pb-2 md:-mx-(--page-gutter) md:pb-14">
        <div className={DETAILS_HERO_BLEED}>
          <Skeleton className="absolute inset-0 rounded-none" />
          <div className={`absolute inset-0 ${DETAILS_HERO_FADE}`} />
        </div>
        <div className="relative flex flex-col gap-7 px-4 pt-55 md:gap-16 md:px-(--page-gutter) md:pt-[calc(var(--page-top)+1.5rem)]">
          <Skeleton className="hidden h-5 w-56 rounded-full md:block" />
          <div className={DETAILS_HERO_GRID}>
            <PendingPoster />
            <Skeleton className="hidden h-8 w-72 rounded-full [grid-area:badge] md:block" />
            <div className={DETAILS_HERO_TEXT}>
              <div className="flex min-w-0 flex-col gap-2 [grid-area:title] md:gap-2.5">
                <PendingTitleSkeleton />
              </div>
              <div className="flex min-w-0 flex-col gap-2 [grid-area:meta]">
                <Skeleton className="h-4 w-1/2 rounded-full md:h-[1lh] md:w-1/3 md:text-lg md:leading-snug" />
                <Skeleton className="h-4 w-4/5 rounded-full md:hidden" />
                {type === 'show' ? <Skeleton className="h-6 w-28 rounded-full md:hidden" /> : null}
              </div>
            </div>
            <div className="min-w-0 [grid-area:actions] md:max-w-180 md:pb-2">
              {type === 'show' ? (
                <RouteShowActionsSkeleton hints={trackingHints} />
              ) : (
                <ActionsSkeleton type={type} />
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-7 px-4 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-x-12 md:gap-y-12 md:px-0">
        <Skeleton className="h-67 w-full rounded-3xl md:col-span-2 md:h-30" />
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-6 w-32 rounded-full" />
          <Skeleton className="h-4 w-full rounded-full" />
          <Skeleton className="h-4 w-full rounded-full" />
          <Skeleton className="h-4 w-3/4 rounded-full" />
        </div>
        <Skeleton className={cn('hidden w-full rounded-3xl md:block', FACTS_HEIGHT[type])} />
      </div>
    </div>
  );
}
