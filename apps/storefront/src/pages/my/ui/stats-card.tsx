'use client';

import { Skeleton } from '@heroui/react';
import { ChartColumn, ChevronRight } from 'lucide-react';
import { useWatchStats } from '@/entities/library';
import { MY_STATS_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { ForwardLink } from '@/shared/ui';
import { statsCardTexts } from '../model/stats-card-texts';

const LATEST_MONTH = { mode: 'month' } as const;

export function StatsCard() {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const { data: stats, isPending, isPaused } = useWatchStats(LATEST_MONTH);
  const { title, details } = statsCardTexts(stats, now, dict.stats, locale);
  const isLoading = isPending && !isPaused;

  return (
    <ForwardLink
      href={MY_STATS_ROUTE}
      className="flex min-h-16 items-center gap-3 rounded-[20px] bg-surface py-3 ps-3.5 pe-3 text-foreground no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus md:hidden"
    >
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent"
      >
        <ChartColumn className="size-5" strokeWidth={2} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold tabular-nums">
          {isLoading ? <Skeleton className="h-lh w-48 rounded-md" /> : title}
        </span>
        <span className="text-[13px] text-muted tabular-nums">
          {isLoading ? <Skeleton className="h-lh w-32 rounded-md" /> : details}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4.5 shrink-0 text-muted" />
    </ForwardLink>
  );
}
