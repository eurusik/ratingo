import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import {
  ListSearchSkeleton,
  SUB_PAGE_TITLE,
  SubPageBackLinkSkeleton,
  SubPageTopBarSkeleton,
} from '@/shared/ui';
import { CREDIT_AVATAR } from './credit-avatar';
import { CREDIT_LIST_LAYOUT } from './credit-list-layout';

const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function TextLineSkeleton({ text, width }: { text: string; width: string }) {
  return (
    <span className={cn('flex h-lh items-center', text)}>
      <Skeleton className={cn('h-3.5 rounded-md', width)} />
    </span>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 py-1.5 md:gap-3.5 md:py-2">
      <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
        <Skeleton className={cn(CREDIT_AVATAR, 'rounded-full')} />
        <span className="flex min-w-0 flex-1 flex-col gap-[5px] md:gap-1.5">
          <TextLineSkeleton text="text-base leading-tight md:text-[17px]" width="h-4 w-36" />
          <TextLineSkeleton text="text-[13px] md:text-sm" width="h-3 w-24" />
        </span>
      </span>
    </div>
  );
}

export function CreditsPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy className="flex flex-col gap-3 pb-10 md:gap-4">
      <span className="sr-only" role="status">
        {label}
      </span>
      <SubPageTopBarSkeleton />
      <SubPageBackLinkSkeleton />
      <div aria-hidden className="flex flex-col gap-3 px-4 md:gap-4 md:px-0">
        <div className={cn(SUB_PAGE_TITLE, 'flex h-lh items-center')}>
          <Skeleton className="h-6 w-65 rounded-lg md:h-7 md:w-90" />
        </div>
        <div className="flex flex-col gap-4 md:gap-7">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
            <div className="flex gap-2">
              <Skeleton className="h-11 w-26 rounded-full" />
              <Skeleton className="h-11 w-45 rounded-full" />
            </div>
            <div className="md:ms-auto md:w-full md:max-w-105">
              <ListSearchSkeleton />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex min-h-tap items-center text-xl">
              <Skeleton className="h-5 w-38 rounded-full" />
            </div>
            <ul className={CREDIT_LIST_LAYOUT.columns}>
              {SKELETON_ROWS.map((key) => (
                <li key={key}>
                  <RowSkeleton />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
