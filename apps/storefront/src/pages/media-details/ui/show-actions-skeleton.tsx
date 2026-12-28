import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { TrackingState } from '@/entities/episode';
import { ActionsSkeleton, MoreMenuSkeleton } from './actions-skeleton';

const CARD = 'flex flex-col gap-3 rounded-3xl bg-surface/45 p-4';

function TextLine({ className, width }: { className: string; width: string }) {
  return (
    <span aria-hidden className={cn('block', className)}>
      <Skeleton className={cn('inline-block h-[0.85em] align-middle', width)} />
    </span>
  );
}

function StartSkeleton() {
  return (
    <div className={CARD}>
      <div>
        <TextLine className="text-[17px] font-extrabold" width="w-40 rounded-md" />
        <TextLine className="mt-1 text-sm" width="w-52 rounded-md" />
      </div>
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
        <Skeleton className="h-13 w-full rounded-full md:flex-1" />
        <div className="flex gap-2.5">
          <Skeleton className="h-12 flex-1 rounded-full md:w-48 md:flex-none" />
          <Skeleton className="h-12 w-28 rounded-full" />
        </div>
        <MoreMenuSkeleton />
      </div>
    </div>
  );
}

interface WatchingSkeletonProps {
  hasUpcoming: boolean;
  markWidth?: string;
  startOver?: ReactNode;
}

function WatchingSkeleton({ hasUpcoming, markWidth, startOver }: WatchingSkeletonProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className={CARD}>
        <div>
          {markWidth ? <Skeleton className={cn('mb-2 h-6 rounded-full', markWidth)} /> : null}
          <div className="flex min-h-tap items-center justify-between gap-2.5">
            <Skeleton className="h-5 w-24 rounded-md" />
            <Skeleton className="h-5 w-28 rounded-md" />
          </div>
        </div>
        <Skeleton className="mb-1 h-1 w-full rounded-xs" />
        <div className="flex min-h-[4.125rem] items-center gap-3">
          <Skeleton className="h-13 w-22 shrink-0 rounded-[10px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-12 rounded-md" />
            <Skeleton className="h-4 w-40 rounded-md" />
          </div>
          <Skeleton className="size-13 shrink-0 rounded-full" />
        </div>
        {hasUpcoming ? (
          <TextLine
            className="border-t border-separator pt-2.5 text-[13px]"
            width="w-48 rounded-md"
          />
        ) : null}
      </div>
      {startOver}
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-13 w-full rounded-full md:w-32" />
        <MoreMenuSkeleton />
      </div>
    </div>
  );
}

function StartOverSkeleton() {
  return <Skeleton className="h-13 w-full rounded-full md:w-48" />;
}

interface ShowActionsSkeletonProps {
  state: TrackingState;
  hasMark?: boolean;
}

export function ShowActionsSkeleton({ state, hasMark = false }: ShowActionsSkeletonProps) {
  switch (state) {
    case 'guest':
      return <ActionsSkeleton type="show" />;
    case 'start':
      return <StartSkeleton />;
    case 'start-watched':
      return (
        <div className="flex flex-col gap-2.5">
          <StartSkeleton />
          <StartOverSkeleton />
        </div>
      );
    case 'watching':
    case 'watching-next':
      return (
        <WatchingSkeleton
          hasUpcoming={state === 'watching-next'}
          markWidth={hasMark ? 'w-24' : undefined}
        />
      );
    case 'watched':
    case 'watched-next':
      return (
        <WatchingSkeleton
          hasUpcoming={state === 'watched-next'}
          markWidth={hasMark ? 'w-36' : undefined}
          startOver={<StartOverSkeleton />}
        />
      );
    case 'rewatching':
    case 'rewatching-next':
      return <WatchingSkeleton hasUpcoming={state === 'rewatching-next'} markWidth="w-24" />;
  }
}
