import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import {
  ChipRowSkeleton,
  ListSearchSkeleton,
  STICKY_TOOLBAR,
  SubPageBackLinkSkeleton,
  SubPageTopBarSkeleton,
} from '@/shared/ui';
import { CREDIT_AVATAR, CREDIT_ROW } from './credit-avatar';
import { CREDIT_LIST_LAYOUT } from './credit-list-layout';
import { CREDITS_PAGE_FRAME } from './credits-page-frame';

const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const TAB_WIDTHS = ['w-28', 'w-50'] as const;

function TextLineSkeleton({ text, width }: { text: string; width: string }) {
  return (
    <span className={cn('flex h-lh items-center', text)}>
      <Skeleton className={cn('h-3.5 rounded-md', width)} />
    </span>
  );
}

function RowSkeleton() {
  return (
    <div className={CREDIT_ROW}>
      <Skeleton className={cn(CREDIT_AVATAR, 'rounded-full')} />
      <span className="ms-2.5 flex min-w-0 flex-1 flex-col gap-0.5">
        <TextLineSkeleton text="text-base" width="h-4 w-36" />
        <TextLineSkeleton text="text-sm" width="h-3 w-24" />
      </span>
    </div>
  );
}

export function CreditsPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy className={CREDITS_PAGE_FRAME}>
      <span className="sr-only" role="status">
        {label}
      </span>
      <SubPageTopBarSkeleton hasToolbarBelow />
      <SubPageBackLinkSkeleton look="title" />
      <div aria-hidden className="flex flex-col gap-3 px-4 md:px-0">
        <div className={cn(STICKY_TOOLBAR, 'overflow-hidden')}>
          <ChipRowSkeleton widths={TAB_WIDTHS} />
        </div>
        <ListSearchSkeleton />
        <div className="flex flex-col gap-1">
          <div className="flex min-h-tap items-center text-xl">
            <Skeleton className="h-5 w-38 rounded-full" />
          </div>
          <ul className={CREDIT_LIST_LAYOUT.card}>
            {SKELETON_ROWS.map((key) => (
              <li key={key}>
                <RowSkeleton />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
