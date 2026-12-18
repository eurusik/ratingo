'use client';

import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { CHOICE_TILE } from '../choice-tile';

const TILES = 3;

export function ReviewSkeleton() {
  const { dict } = useTranslation();
  return (
    <div role="status" aria-busy className="flex flex-col gap-5 md:gap-4">
      <span className="sr-only">{dict.common.loading}</span>
      <div className="flex h-11 items-center justify-between gap-3 md:h-9 md:justify-end">
        <Skeleton className="h-3.5 w-24 rounded-full md:hidden" />
        <Skeleton className="h-3.5 w-14 rounded-full" />
      </div>
      <div className="flex flex-col gap-1.5 md:gap-1">
        <Skeleton className="h-8 w-3/4 rounded-lg md:h-7 md:w-56" />
        <Skeleton className="h-4 w-full rounded-full md:w-80" />
        <Skeleton className="h-4 w-1/2 rounded-full md:hidden" />
      </div>
      <Skeleton className="h-10 w-full rounded-xl" />
      <div className="flex flex-col gap-2.5 md:grid md:grid-cols-2">
        {Array.from({ length: TILES }, (_, index) => (
          <div key={index} className={cn(CHOICE_TILE, 'cursor-default px-3.5 py-2.5')}>
            <Skeleton className="h-[60px] w-10 shrink-0 rounded-lg" />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5 rounded-full" />
              <Skeleton className="h-3 w-2/5 rounded-full" />
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1 md:hidden">
        <Skeleton className="h-13 w-full rounded-full" />
        <div className="flex h-11 items-center justify-center">
          <Skeleton className="h-4 w-28 rounded-full" />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2.5 border-t border-separator pt-4 max-md:hidden">
        <Skeleton className="h-11 w-36 rounded-full" />
        <Skeleton className="h-11 w-32 rounded-full" />
      </div>
    </div>
  );
}
