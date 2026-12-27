'use client';

import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { MEDIA_ROW_POSTER, ROW_FRAME } from '@/shared/ui';
import { STATS_COLUMN } from './period-stats';
import { SUMMARY_GRID, SUMMARY_TILE, SUMMARY_TILES } from './stats-summary';
import { LIST_TITLE } from './title-lists';
import { CHART_CARD, CHART_PLOT, CHART_READOUT } from './watch-chart';

const TILES = ['movies', 'episodes'];
const ROWS = 5;

function TileSkeleton() {
  return (
    <span className={SUMMARY_TILE}>
      <span className="flex h-5 items-center justify-between">
        <Skeleton className="h-3.5 w-14 rounded-md" />
        <Skeleton className="h-3.5 w-10 rounded-md" />
      </span>
      <Skeleton className="h-6.5 w-12 rounded-md" />
      <span className="h-5" />
    </span>
  );
}

function RowSkeleton() {
  return (
    <li className={ROW_FRAME}>
      <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
        <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
        <span className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-2/5 rounded-md" />
          <Skeleton className="h-3.5 w-1/3 rounded-md" />
        </span>
      </span>
      <Skeleton className="h-4 w-14 shrink-0 rounded-md" />
    </li>
  );
}

export function PeriodStatsSkeleton() {
  return (
    <div aria-hidden className={STATS_COLUMN}>
      <div className={SUMMARY_GRID}>
        <span className="flex flex-col gap-1 lg:justify-center">
          <Skeleton className="h-5 w-28 rounded-md" />
          <Skeleton className="h-10 w-36 rounded-md md:h-12" />
          <Skeleton className="mt-1 h-5 w-56 rounded-md" />
        </span>
        <div className={SUMMARY_TILES}>
          {TILES.map((tile) => (
            <TileSkeleton key={tile} />
          ))}
        </div>
      </div>
      <div className={CHART_CARD}>
        <span className={cn(CHART_READOUT, 'flex-col justify-start gap-2')}>
          <Skeleton className="h-3.5 w-16 rounded-md" />
          <Skeleton className="h-4 w-52 rounded-md" />
          <Skeleton className="h-3.5 w-40 rounded-md" />
        </span>
        <div>
          <Skeleton className={cn('w-full rounded-xl', CHART_PLOT)} />
          <span className="mt-1.5 block h-4" />
        </div>
      </div>
      <div>
        <span className={cn('flex', LIST_TITLE)}>
          <Skeleton className="h-lh w-44 rounded-md" />
        </span>
        <ul className="flex flex-col">
          {Array.from({ length: ROWS }, (_, row) => (
            <RowSkeleton key={row} />
          ))}
        </ul>
      </div>
    </div>
  );
}
