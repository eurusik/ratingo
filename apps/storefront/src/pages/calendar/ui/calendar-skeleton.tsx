import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { CalendarMediaType } from '@/shared/api';
import { MEDIA_ROW_POSTER } from '@/shared/ui';
import { WEEK_LENGTH } from '../model/calendar-dates';
import {
  CALENDAR_ROOT,
  DAY_HEADER,
  DAY_LABEL_TEXT,
  DAY_SECTION,
  DAY_STRIP,
  dayTileHeight,
  RELEASE_LIST,
  HEADER_ROW,
  modePillsSkeleton,
  TYPE_SWITCH_ROW,
  WEEK_ARROW_SIZE,
  WEEK_STRIP_PANE,
  WEEK_STRIP_SCROLLER,
  WEEK_BAR_FRAME,
} from './calendar-layout';

const SKELETON_DAYS = 2;
const SKELETON_ROWS = 4;

const ROW_LINE_WIDTHS = {
  show: ['w-3/5', 'w-16', 'w-20'],
  movie: ['w-3/5', 'w-24', 'w-16'],
} as const satisfies Record<CalendarMediaType, readonly string[]>;

function RowSkeleton({ type }: { type: CalendarMediaType }) {
  const [title, identity, status] = ROW_LINE_WIDTHS[type];

  return (
    <li className="flex items-center gap-3 py-1.5 md:gap-3.5 md:py-2">
      <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
        <Skeleton className={cn(MEDIA_ROW_POSTER, 'shrink-0')} />
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className={cn('h-4 rounded-full', title)} />
          <Skeleton className={cn('h-3 rounded-full', identity)} />
          <Skeleton className={cn('h-3 rounded-full', status)} />
        </span>
      </span>
      <Skeleton className="size-11 shrink-0 rounded-full" />
    </li>
  );
}

interface CalendarListSkeletonProps {
  label: string;
  type?: CalendarMediaType;
}

export function CalendarListSkeleton({ label, type = 'show' }: CalendarListSkeletonProps) {
  return (
    <div>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden>
        {Array.from({ length: SKELETON_DAYS }, (_, day) => (
          <div key={day} className={DAY_SECTION}>
            <div className={DAY_HEADER}>
              <Skeleton className={cn(DAY_LABEL_TEXT, 'h-[1lh] w-36 rounded-full')} />
            </div>
            <ul className={RELEASE_LIST}>
              {Array.from({ length: SKELETON_ROWS }, (_, row) => (
                <RowSkeleton key={row} type={type} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeekStripSkeleton({ isCompact = false }: { isCompact?: boolean }) {
  return (
    <div aria-hidden className={DAY_STRIP}>
      {Array.from({ length: WEEK_LENGTH }, (_, index) => (
        <div
          key={index}
          className={cn(
            'flex flex-col items-center justify-center gap-1 md:block',
            dayTileHeight(isCompact),
          )}
        >
          {isCompact ? null : <Skeleton className="h-4 w-5 rounded-full md:hidden" />}
          <Skeleton className="size-10 rounded-full md:size-full md:rounded-2xl" />
          <span className="h-1.25 md:hidden" />
        </div>
      ))}
    </div>
  );
}

export function CalendarPageSkeleton({ label }: { label: string }) {
  return (
    <div className={CALENDAR_ROOT}>
      <div aria-hidden className={HEADER_ROW}>
        <div className={cn(TYPE_SWITCH_ROW, 'min-h-tap gap-5 md:hidden')}>
          <Skeleton className="h-9 w-32 rounded-xl" />
          <Skeleton className="h-9 w-28 rounded-xl" />
        </div>
        <div className="flex min-h-tap items-center gap-5 max-md:hidden">
          <Skeleton className="h-10 w-35 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
        <span className="h-7 w-px shrink-0 bg-separator max-md:hidden" />
        <Skeleton className={cn(modePillsSkeleton('show'), 'max-md:hidden')} />
      </div>
      <div aria-hidden className={WEEK_BAR_FRAME}>
        <div className="flex min-h-11 items-center gap-1.5">
          <Skeleton className={cn(modePillsSkeleton('show'), 'md:hidden')} />
          <span className="flex-1 md:hidden" />
          <Skeleton className="me-1 size-7.5 shrink-0 rounded-[9px] md:hidden" />
          <div className="flex flex-1 flex-col gap-1.5 max-md:hidden">
            <Skeleton className="h-5 w-32 rounded-full" />
            <Skeleton className="h-3 w-20 rounded-full" />
          </div>
          <Skeleton className={cn('hidden md:block', WEEK_ARROW_SIZE)} />
          <Skeleton className={cn('hidden md:block', WEEK_ARROW_SIZE)} />
        </div>
        <div className={WEEK_STRIP_SCROLLER}>
          <div className={WEEK_STRIP_PANE}>
            <WeekStripSkeleton />
          </div>
        </div>
      </div>
      <CalendarListSkeleton label={label} />
    </div>
  );
}
