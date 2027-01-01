'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Skeleton, buttonVariants } from '@heroui/react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { MainLibraryList } from '@/entities/library';
import {
  ChipRowSkeleton,
  EmptyPage,
  ForwardLink,
  LateReveal,
  ListSearchSkeleton,
  MASCOT_CARD_ACTION,
  MEDIA_ROW_POSTER,
  SwitchedReveal,
  SectionError,
  SegmentedFilterSkeleton,
  STICKY_TOOLBAR,
} from '@/shared/ui';
import { PeopleListSkeleton } from './people-skeleton';

const SKELETON_ROWS = 10;

type RowAction = 'check' | 'pill' | 'none';

const ACTION_SKELETON: Record<Exclude<RowAction, 'none'>, string> = {
  check: 'size-11 rounded-full',
  pill: 'h-11 w-18 rounded-full',
};

interface RowsSkeletonProps {
  rows?: number;
  action?: RowAction;
  hasMenu?: boolean;
}

function RowsSkeleton({
  rows = SKELETON_ROWS,
  action = 'none',
  hasMenu = true,
}: RowsSkeletonProps) {
  return (
    <ul aria-hidden className="flex flex-col">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="flex items-center gap-3 py-1.5 md:gap-3.5 md:py-2">
          <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
            <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/5 rounded-md" />
              <Skeleton className="h-3.5 w-1/4 rounded-md" />
              <Skeleton className="h-3.5 w-1/3 rounded-md" />
            </span>
          </span>
          {action === 'none' ? null : (
            <Skeleton className={cn('shrink-0', ACTION_SKELETON[action])} />
          )}
          {hasMenu ? (
            <span className="flex size-11 shrink-0 items-center justify-center max-md:hidden">
              <Skeleton className="h-1.5 w-5 rounded-full" />
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function LateRows({ action }: Pick<RowsSkeletonProps, 'action'>) {
  return (
    <LateReveal>
      <RowsSkeleton action={action} />
    </LateReveal>
  );
}

const SECTION_TITLE_TEXT = 'text-xl font-extrabold md:text-2xl';

function DayHeaderSkeleton() {
  return (
    <span className="mt-2.5 mb-0.5 flex items-center justify-between border-b border-separator pb-1.5 text-[15px] md:text-base">
      <Skeleton className="h-lh w-32 rounded-md" />
      <Skeleton className="h-3.5 w-24 rounded-md" />
    </span>
  );
}

function SectionTitleSkeleton() {
  return (
    <span className={cn('flex pt-4 pb-1', SECTION_TITLE_TEXT)}>
      <Skeleton className="h-lh w-36 rounded-md" />
    </span>
  );
}

const TYPE_FILTER_WIDTHS = ['w-14', 'w-20', 'w-22'] as const;

const WATCHING_FILTER_WIDTHS = ['w-28', 'w-32', 'w-30'] as const;

function ListSkeletonBody({ list }: { list: MainLibraryList }) {
  if (list === 'people') return <PeopleListSkeleton />;
  if (list === 'plan') {
    return (
      <div className="flex flex-col gap-3">
        <ListSearchSkeleton />
        <div className="-mx-4 flex items-center gap-2 overflow-hidden px-4 md:mx-0 md:justify-between md:px-0">
          <SegmentedFilterSkeleton widths={TYPE_FILTER_WIDTHS} />
          <Skeleton className="h-11 w-44 shrink-0 rounded-full" />
        </div>
        <RowsSkeleton action="pill" />
      </div>
    );
  }
  if (list === 'history') {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-17 rounded-[20px] md:hidden" />
        <ListSearchSkeleton />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex h-lh items-center text-sm md:hidden">
            <Skeleton className="h-4 w-36 rounded-md" />
          </span>
          <SegmentedFilterSkeleton widths={TYPE_FILTER_WIDTHS} />
        </div>
        <div className="flex flex-col">
          <SectionTitleSkeleton />
          <DayHeaderSkeleton />
          <RowsSkeleton action="pill" />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <ListSearchSkeleton />
      <div className="-mx-4 overflow-hidden px-4 md:mx-0 md:px-0">
        <SegmentedFilterSkeleton widths={WATCHING_FILTER_WIDTHS} />
      </div>
      <div className="flex flex-col">
        <SectionTitleSkeleton />
        <RowsSkeleton action="check" />
      </div>
    </div>
  );
}

export function LibraryListSkeleton({ list }: { list: MainLibraryList }) {
  const { dict } = useTranslation();

  return (
    <div role="status" aria-busy className="flex flex-col">
      <span className="sr-only">{dict.common.loading}</span>
      <ListSkeletonBody list={list} />
    </div>
  );
}

export function ChipsSkeleton() {
  return (
    <div className={cn(STICKY_TOOLBAR, 'md:hidden')}>
      <ChipRowSkeleton widths={['w-28', 'w-21', 'w-44', 'w-32']} />
    </div>
  );
}

interface ListFailureProps {
  onRetry: () => void;
  isRetrying?: boolean;
}

export function ListFailure({ onRetry, isRetrying }: ListFailureProps) {
  const { dict } = useTranslation();

  return (
    <SwitchedReveal className="py-4">
      <SectionError
        title={dict.my.failed}
        onRetry={onRetry}
        isRetrying={isRetrying}
        className="min-h-80"
      />
    </SwitchedReveal>
  );
}

interface EmptyListProps {
  mascot: ComponentProps<typeof EmptyPage>['mascot'];
  title: string;
  text: string;
  action: string;
  href: string;
}

export function EmptyList({ mascot, title, text, action, href }: EmptyListProps) {
  return (
    <SwitchedReveal className="flex flex-1 flex-col">
      <EmptyPage mascot={mascot} title={title} titleAs="h3" text={text}>
        <ForwardLink
          href={href}
          className={cn(buttonVariants({ variant: 'primary' }), MASCOT_CARD_ACTION)}
        >
          {action}
        </ForwardLink>
      </EmptyPage>
    </SwitchedReveal>
  );
}

export function MatchCount({ count, isUpdating }: { count: number; isUpdating: boolean }) {
  const { dict, locale } = useTranslation();
  return (
    <p role="status" className="min-h-5 text-sm text-muted tabular-nums">
      {isUpdating ? null : (
        <span className={count === 0 ? 'sr-only' : undefined}>
          {interpolate(pluralize(count, dict.my.search.matches, locale), { count })}
        </span>
      )}
    </p>
  );
}

export function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className={cn('flex items-center gap-2 pt-4 pb-1', SECTION_TITLE_TEXT)}>
      {children}
    </h3>
  );
}
