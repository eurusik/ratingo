import { ReviewsBoardSkeleton } from '@/widgets/media-reviews';
import { SubPageBackLinkSkeleton, SubPageTopBarSkeleton } from '@/shared/ui';

export function ReviewsPageSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-3 pb-10 md:gap-4">
      <SubPageTopBarSkeleton />
      <SubPageBackLinkSkeleton />
      <div className="px-4 md:px-0">
        <ReviewsBoardSkeleton label={label} withSort />
      </div>
    </div>
  );
}
