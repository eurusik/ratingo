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
      <div className="flex flex-col gap-2">
        <Skeleton className="h-1 w-full rounded-full" />
        <Skeleton className="h-3.5 w-32 rounded-full md:hidden" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-40 rounded-lg" />
        <Skeleton className="h-4 w-64 rounded-full" />
      </div>
      <Skeleton className="h-11 w-full rounded-xl" />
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
    </div>
  );
}
