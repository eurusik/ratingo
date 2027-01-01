'use client';

import { useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import {
  libraryListRoute,
  usePrefetchWatchStats,
  useWatchStats,
  type WatchPeriod,
} from '@/entities/library';
import { LibraryShell } from '@/widgets/library-nav';
import type { WatchStats } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { useClientNow, usePendingWhileMoving, whenIdleOnFastConnection } from '@/shared/lib';
import {
  BackLink,
  PageHeader,
  Reveal,
  SECTION_TITLE_DESKTOP,
  SectionError,
  SegmentedFilter,
  SPLIT_SHELL_HEADER,
  STICKY_TOOLBAR,
} from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import { periodTitle, shownPeriodTitle } from '../model/period-names';
import { STATS_MODES, periodInMode, periodSteps } from '../model/stats-period';
import { showStatsPeriod, useStatsPeriod } from '../model/use-stats-period';
import { PeriodStats } from './period-stats';
import { PeriodSwitch } from './period-switch';
import { PeriodStatsSkeleton } from './stats-skeleton';

const UPDATING_OPACITY = 0.6;

function StatsHeader() {
  const { dict } = useTranslation();

  return (
    <PageHeader
      title={dict.my.statsTitle}
      titleClassName={SECTION_TITLE_DESKTOP}
      className={SPLIT_SHELL_HEADER}
      leading={
        <BackLink
          fallbackHref={libraryListRoute('history')}
          aria-label={dict.stats.back}
          className="-ms-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground md:hidden"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
    />
  );
}

function ModeFilter({ period, shown }: { period: WatchPeriod; shown: WatchStats | undefined }) {
  const { dict } = useTranslation();

  return (
    <div className={cn(STICKY_TOOLBAR, 'flex items-center gap-2')}>
      <SegmentedFilter
        label={dict.stats.periodLabel}
        options={STATS_MODES.map((id) => ({ id, label: dict.stats.mode[id] }))}
        value={period.mode}
        onChange={(mode) => showStatsPeriod(periodInMode(shown, mode))}
        isProminent
        className="px-0"
      />
    </div>
  );
}

function usePrefetchNeighbours(shown: WatchStats | undefined) {
  const prefetch = usePrefetchWatchStats();

  useEffect(() => {
    if (!shown || shown.isEmptyHistory) return;
    const { mode, key } = shown.period;
    const { previous, next } = periodSteps({ mode, at: key ?? undefined }, shown, Date.now());
    const otherModes = STATS_MODES.filter((other) => other !== mode);
    return whenIdleOnFastConnection(() => {
      for (const period of [previous, next, ...otherModes.map((to) => periodInMode(shown, to))]) {
        if (period) prefetch(period);
      }
    });
  }, [shown, prefetch]);
}

function Stats() {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const period = useStatsPeriod();
  const query = useWatchStats(period);
  const { data, isPlaceholderData: isUpdating } = query;
  const isWaitingForNetwork = query.isPaused && (isUpdating || !data);
  const hasNoAnswer = isWaitingForNetwork || (query.isError && !data);
  const isPending = usePendingWhileMoving(!data && !hasNoAnswer);
  const hasFailed = hasNoAnswer && !isPending;
  const stats = isPending ? undefined : data;
  usePrefetchNeighbours(isUpdating ? undefined : stats);

  const shownTitle = stats && shownPeriodTitle(stats, now, dict.stats, locale);
  const title = period.at ? periodTitle(period.at, now, locale) : shownTitle;
  const renderPeriod = () => {
    if (hasFailed) {
      return (
        <Reveal>
          <SectionError
            title={dict.stats.failedTitle}
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
            className="min-h-80"
          />
        </Reveal>
      );
    }
    if (!stats) return <PeriodStatsSkeleton />;
    return (
      <Reveal className="flex flex-1 flex-col">
        <Reveal
          key={`${stats.period.mode}:${stats.period.key}`}
          fromOpacity={UPDATING_OPACITY}
          className={cn('flex flex-1 flex-col transition-opacity', isUpdating && 'opacity-60')}
        >
          <PeriodStats stats={stats} now={now} />
        </Reveal>
      </Reveal>
    );
  };

  return (
    <>
      <ModeFilter period={period} shown={stats} />
      <PullToRefresh fillsHeight onRefresh={() => query.refetch()}>
        <div aria-busy={isUpdating || isPending} className="flex flex-1 flex-col gap-3">
          {hasFailed && title === undefined ? null : (
            <PeriodSwitch
              mode={period.mode}
              title={title}
              steps={periodSteps(period, stats, now)}
            />
          )}
          {renderPeriod()}
        </div>
      </PullToRefresh>
    </>
  );
}

function StatsSkeleton() {
  const period = useStatsPeriod();

  return (
    <>
      <ModeFilter period={period} shown={undefined} />
      <div className="flex flex-1 flex-col gap-3">
        <PeriodSwitch mode={period.mode} title={undefined} steps={{}} />
        <PeriodStatsSkeleton />
      </div>
    </>
  );
}

export function StatsView() {
  return (
    <LibraryShell current="stats" header={<StatsHeader />} skeleton={<StatsSkeleton />}>
      <Stats />
    </LibraryShell>
  );
}

export function StatsViewSkeleton() {
  return (
    <LibraryShell current="stats" header={<StatsHeader />} skeleton={<StatsSkeleton />}>
      <StatsSkeleton />
    </LibraryShell>
  );
}
