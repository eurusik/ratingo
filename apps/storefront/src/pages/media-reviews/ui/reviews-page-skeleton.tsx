import { Skeleton } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { ReviewsBoardSkeleton } from '@/widgets/media-reviews';
import { ReviewsTopBarFrame, TOP_BAR_SLOT } from './reviews-top-bar-frame';

export function ReviewsPageSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-3 pb-10 md:gap-4">
      <ReviewsTopBarFrame
        leading={
          <span className={TOP_BAR_SLOT}>
            <ChevronLeft aria-hidden className="size-6 text-foreground" />
          </span>
        }
        title={<Skeleton className="h-4 w-44 rounded-full" />}
      />
      <div className="hidden min-h-tap items-center md:flex">
        <Skeleton className="h-4 w-24 rounded-full" />
      </div>
      <div className="px-4 md:px-0">
        <ReviewsBoardSkeleton label={label} withSort />
      </div>
    </div>
  );
}
