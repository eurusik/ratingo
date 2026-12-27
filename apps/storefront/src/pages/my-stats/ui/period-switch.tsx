'use client';

import { Button, Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { WatchPeriod } from '@/entities/library';
import { useTranslation } from '@/shared/i18n';
import type { PeriodSteps } from '../model/stats-period';
import { showStatsPeriod } from '../model/use-stats-period';

const SWITCH_ROW = 'flex min-h-11 items-center';
const STEP_BUTTON = 'size-11 rounded-full';

interface PeriodSwitchProps {
  mode: WatchPeriod['mode'];
  title: string | undefined;
  steps: PeriodSteps;
}

function show(period: WatchPeriod | undefined) {
  return () => {
    if (period) showStatsPeriod(period);
  };
}

export function PeriodSwitch({ mode, title, steps }: PeriodSwitchProps) {
  const { dict } = useTranslation();
  const heading = (
    <h2
      aria-live="polite"
      className={cn(
        'flex min-h-lh items-center justify-center text-xl font-extrabold tracking-tight tabular-nums',
        mode !== 'all' && 'md:min-w-36',
      )}
    >
      {title ?? <Skeleton className="h-6 w-28 rounded-md" />}
    </h2>
  );

  if (mode === 'all') {
    return <div className={`${SWITCH_ROW} justify-center md:justify-start`}>{heading}</div>;
  }

  return (
    <div className={`${SWITCH_ROW} justify-between md:justify-start md:gap-1`}>
      <Button
        isIconOnly
        variant="ghost"
        aria-label={dict.stats.previous[mode]}
        isDisabled={!steps.previous}
        onPress={show(steps.previous)}
        className={`-ms-2 ${STEP_BUTTON}`}
      >
        <ChevronLeft aria-hidden className="size-6" />
      </Button>
      {heading}
      <Button
        isIconOnly
        variant="ghost"
        aria-label={dict.stats.next[mode]}
        isDisabled={!steps.next}
        onPress={show(steps.next)}
        className={`-me-2 ${STEP_BUTTON}`}
      >
        <ChevronRight aria-hidden className="size-6" />
      </Button>
    </div>
  );
}
