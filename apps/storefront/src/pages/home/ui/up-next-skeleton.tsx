import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { MEDIA_CARD_FRAME, MEDIA_CARD_GAP, MEDIA_CARD_POSTER } from '@/shared/ui';

export const UP_NEXT_CARD_WIDTH =
  'w-(--rail-card-width) [--rail-card-width:17.5rem] md:[--rail-card-width:18.75rem]';

const PLACEHOLDERS = 4;

function UpNextCardSkeleton() {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center',
        MEDIA_CARD_FRAME,
        MEDIA_CARD_GAP,
        UP_NEXT_CARD_WIDTH,
      )}
    >
      <Skeleton className={cn('shrink-0', MEDIA_CARD_POSTER)} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton className="h-3.5 w-4/5 rounded-full" />
        <Skeleton className="h-3 w-2/5 rounded-full" />
        <Skeleton className="h-3 w-3/5 rounded-full" />
      </div>
      <Skeleton className="size-11 shrink-0 rounded-full" />
    </div>
  );
}

export function UpNextSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('flex-col gap-2', className)}>
      <div className="flex min-h-tap items-center justify-between gap-3 px-4 md:px-0">
        <Skeleton className="h-5 w-28 rounded-full" />
        <Skeleton className="h-3.5 w-10 rounded-full" />
      </div>
      <div className="flex gap-3 overflow-hidden px-4 md:gap-4 md:px-0">
        {Array.from({ length: PLACEHOLDERS }, (_, index) => (
          <UpNextCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
