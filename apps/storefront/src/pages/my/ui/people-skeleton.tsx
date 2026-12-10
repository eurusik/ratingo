'use client';

import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { ReleaseTileSkeleton } from '@/entities/media';
import { useFollowedPeopleCount } from '@/entities/person';
import { useTranslation } from '@/shared/i18n';
import { PHONE_CARD_LIST, Rail, RailItem } from '@/shared/ui';
import { useFollowedUpcoming } from '../model/people-queries';

const DEFAULT_PEOPLE_ROWS = 5;
const MAX_PEOPLE_ROWS = 10;
const ROWS_WITH_NEXT = 2;

const TILE_SLOTS = [
  { id: 'phone-1', visibility: '' },
  { id: 'phone-2', visibility: '' },
  { id: 'phone-3', visibility: '' },
  { id: 'phone-4', visibility: '' },
  { id: 'md-5', visibility: 'max-md:hidden' },
  { id: 'md-6', visibility: 'max-md:hidden' },
  { id: 'lg-7', visibility: 'max-lg:hidden' },
  { id: 'xl-8', visibility: 'max-xl:hidden' },
  { id: '2xl-9', visibility: 'max-2xl:hidden' },
] as const;

interface SectionHeaderSkeletonProps {
  width: string;
  hasPhoneCount?: boolean;
}

function SectionHeaderSkeleton({ width, hasPhoneCount = false }: SectionHeaderSkeletonProps) {
  return (
    <div className="flex min-h-tap items-center px-4 text-xl md:px-0">
      <Skeleton className={cn('h-5 rounded-full', width)} />
      {hasPhoneCount ? <Skeleton className="ms-2 h-3.5 w-4 rounded-full md:hidden" /> : null}
    </div>
  );
}

function TextLineSkeleton({ text, width }: { text: string; width: string }) {
  return (
    <span className={cn('flex h-lh items-center', text)}>
      <Skeleton className={cn('h-3.5 rounded-md', width)} />
    </span>
  );
}

const ROW_TEXT = 'text-[13px] md:text-sm';

function PersonRowSkeleton({ hasNext }: { hasNext: boolean }) {
  return (
    <div className="flex items-center gap-3 py-1.5 md:gap-3.5 md:py-2">
      <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
        <Skeleton className="size-15 shrink-0 rounded-full md:size-16" />
        <span className="flex min-w-0 flex-1 flex-col gap-[5px] md:gap-1.5">
          <TextLineSkeleton text="text-base leading-tight md:text-[17px]" width="h-4 w-2/5" />
          <TextLineSkeleton text={ROW_TEXT} width="w-1/3" />
          {hasNext ? <TextLineSkeleton text={ROW_TEXT} width="w-1/2" /> : null}
          <span className="mt-0.5 grid w-full max-w-45 gap-1 md:max-w-50">
            <span />
            <Skeleton className="h-1 rounded-xs" />
          </span>
        </span>
      </span>
    </div>
  );
}

function useExpectedUpcomingTiles(): number {
  const upcoming = useFollowedUpcoming();
  const peopleCount = useFollowedPeopleCount();
  if (upcoming?.data) return Math.min(upcoming.data.length, TILE_SLOTS.length);
  if (upcoming?.isError || !peopleCount) return 0;
  return TILE_SLOTS.length;
}

export function UpcomingRailSkeleton() {
  const { dict } = useTranslation();
  const tiles = useExpectedUpcomingTiles();

  if (tiles === 0) return null;

  return (
    <div aria-hidden className="-mx-4 flex flex-col gap-2 md:mx-0 md:[--page-gutter:0px]">
      <SectionHeaderSkeleton width="w-64" />
      <Rail label={dict.myPeople.upcoming} itemSize="tile" memoryKey="my-people-upcoming-skeleton">
        {TILE_SLOTS.slice(0, tiles).map((slot) => (
          <RailItem key={slot.id} className={slot.visibility}>
            <ReleaseTileSkeleton />
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}

function skeletonRowCount(peopleCount: number | undefined): number {
  if (peopleCount === undefined) return DEFAULT_PEOPLE_ROWS;
  return Math.min(peopleCount, MAX_PEOPLE_ROWS);
}

export function PeopleListSkeleton() {
  const peopleCount = useFollowedPeopleCount();

  if (peopleCount === 0) return null;

  return (
    <div aria-hidden className="flex flex-col gap-6 md:gap-7">
      <UpcomingRailSkeleton />
      <div className="flex flex-col gap-2">
        <div className="-mx-4 md:mx-0">
          <SectionHeaderSkeleton width="w-28" hasPhoneCount />
        </div>
        <ul className={PHONE_CARD_LIST}>
          {Array.from({ length: skeletonRowCount(peopleCount) }, (_, index) => (
            <li key={index}>
              <PersonRowSkeleton hasNext={index < ROWS_WITH_NEXT} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
