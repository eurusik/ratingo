import { Skeleton } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { SUB_PAGE_TOP_BAR_SLOT, SubPageTopBarFrame } from './sub-page-top-bar-frame';

export function SubPageTopBarSkeleton({ hasToolbarBelow }: { hasToolbarBelow?: boolean }) {
  return (
    <SubPageTopBarFrame
      hasToolbarBelow={hasToolbarBelow}
      leading={
        <span className={SUB_PAGE_TOP_BAR_SLOT}>
          <ChevronLeft aria-hidden className="size-6 text-foreground" />
        </span>
      }
      title={<Skeleton className="h-4 w-44 rounded-full" />}
    />
  );
}

export function SubPageBackLinkSkeleton({ look = 'crumb' }: { look?: 'crumb' | 'title' }) {
  return (
    <div className="hidden min-h-tap items-center md:flex">
      <Skeleton className={look === 'title' ? 'h-7 w-72 rounded-lg' : 'h-4 w-24 rounded-full'} />
    </div>
  );
}
