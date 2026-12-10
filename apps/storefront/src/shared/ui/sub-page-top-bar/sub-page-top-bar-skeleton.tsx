import { Skeleton } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { SUB_PAGE_TOP_BAR_SLOT, SubPageTopBarFrame } from './sub-page-top-bar-frame';

export function SubPageTopBarSkeleton() {
  return (
    <SubPageTopBarFrame
      leading={
        <span className={SUB_PAGE_TOP_BAR_SLOT}>
          <ChevronLeft aria-hidden className="size-6 text-foreground" />
        </span>
      }
      title={<Skeleton className="h-4 w-44 rounded-full" />}
    />
  );
}

export function SubPageBackLinkSkeleton() {
  return (
    <div className="hidden min-h-tap items-center md:flex">
      <Skeleton className="h-4 w-24 rounded-full" />
    </div>
  );
}
