'use client';

import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { ListSearchSkeleton, MEDIA_ROW_POSTER } from '@/shared/ui';
import { LoadingStatus } from './loading-status';
import { FOLLOWED_LIST } from './settings-card';

const FOLLOWED_ROWS = 5;

export function FollowedRowsSkeleton() {
  return (
    <div className={FOLLOWED_LIST}>
      {Array.from({ length: FOLLOWED_ROWS }, (_, index) => (
        <div key={index} className="flex items-center gap-3.5 py-1.5 md:gap-4.5 md:py-2">
          <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4.5 w-3/5 rounded-md" />
            <Skeleton className="h-3.5 w-1/4 rounded-md" />
            <Skeleton className="h-3.5 w-2/5 rounded-md" />
          </span>
          <Skeleton className="h-11 w-26 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function FollowedSkeleton() {
  return (
    <LoadingStatus className="flex flex-col gap-2">
      <ListSearchSkeleton />
      <FollowedRowsSkeleton />
    </LoadingStatus>
  );
}
