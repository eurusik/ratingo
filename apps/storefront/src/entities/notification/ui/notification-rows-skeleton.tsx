'use client';

import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { MEDIA_ROW_POSTER } from '@/shared/ui';

const DISCUSSION_EVERY = 3;

function ReleaseRowSkeleton() {
  return (
    <>
      <Skeleton className={cn(MEDIA_ROW_POSTER, 'shrink-0')} />
      <span className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4.5 w-3/5 rounded-md" />
        <Skeleton className="h-3.5 w-1/3 rounded-md" />
        <Skeleton className="h-3.5 w-1/2 rounded-md" />
      </span>
    </>
  );
}

function DiscussionRowSkeleton() {
  return (
    <>
      <Skeleton className="size-10 shrink-0 self-start rounded-full" />
      <span className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4.5 w-1/2 rounded-md" />
        <Skeleton className="h-3.5 w-2/5 rounded-md" />
        <Skeleton className="h-8 w-4/5 rounded-2xl" />
      </span>
      <Skeleton className="h-11.25 w-7.5 shrink-0 rounded-md" />
      <span className="w-2 shrink-0 md:w-7" />
    </>
  );
}

export function NotificationRowsSkeleton({ rows }: { rows: number }) {
  const { dict } = useTranslation();
  return (
    <div role="status" aria-busy>
      <span className="sr-only">{dict.common.loading}</span>
      <ul className="flex flex-col">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="flex items-center gap-3.5 py-1.5 md:gap-4.5 md:py-2">
            {index % DISCUSSION_EVERY === 0 ? <DiscussionRowSkeleton /> : <ReleaseRowSkeleton />}
          </li>
        ))}
      </ul>
    </div>
  );
}
