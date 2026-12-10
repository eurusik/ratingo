'use client';

import { Meter, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import type { CreditGroup } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { interpolate, interpolateNodes, useTranslation } from '@/shared/i18n';
import { ForwardLink, TRACKING_CARD, TrackingCard } from '@/shared/ui';
import {
  summarizeProgress,
  usePersonProgress,
  type ProgressSummary,
} from '../model/use-person-progress';

const HEADING_ROW = 'flex min-h-[25.5px] items-center gap-2.5';
const NEXT_ROW =
  'flex min-h-11 items-center gap-2 border-t border-separator pt-2 text-[13px] text-muted md:min-h-10 md:text-sm';
const METER_WIDTH = 'w-full max-w-45';

export function ProgressCardSkeleton() {
  return (
    <div aria-hidden className={TRACKING_CARD}>
      <div className={HEADING_ROW}>
        <Skeleton className="h-4 w-44 rounded-full" />
        <span className="flex-1" />
        <Skeleton className="h-3.5 w-10 rounded-full" />
      </div>
      <div className={`flex h-2 items-end ${METER_WIDTH}`}>
        <Skeleton className="h-1 w-full rounded-full" />
      </div>
      <div className={NEXT_ROW}>
        <Skeleton className="h-3.5 w-40 rounded-full" />
      </div>
    </div>
  );
}

function NextTitle({ next }: { next: NonNullable<ProgressSummary['next']> }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;
  const title = (
    <span className="font-semibold text-foreground">
      {interpolate(labels.quoted, { title: next.title })}
    </span>
  );

  return (
    <ForwardLink href={mediaRoute(next.type, next.slug)} className={`${NEXT_ROW} no-underline`}>
      <ChevronRight aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {next.year === undefined
          ? interpolateNodes(labels.nextUndated, { title })
          : interpolateNodes(labels.next, { title, year: next.year })}
      </span>
    </ForwardLink>
  );
}

function ProgressSummaryCard({ summary }: { summary: ProgressSummary }) {
  const { dict, locale } = useTranslation();
  const labels = dict.personPage.progress;
  const group = dict.person.groups[summary.group].toLocaleLowerCase(locale);

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div className={HEADING_ROW}>
            <h2 id={headingId} className="min-w-0 flex-1 truncate text-[17px] font-extrabold">
              {interpolate(labels.title, { group })}
            </h2>
            <span className="text-sm font-semibold text-muted tabular-nums">
              {summary.seen}/{summary.total}
            </span>
          </div>
          <Meter
            aria-label={labels.label}
            value={summary.seen}
            maxValue={summary.total}
            size="sm"
            className={METER_WIDTH}
          >
            <Meter.Track>
              <Meter.Fill />
            </Meter.Track>
          </Meter>
          {summary.next ? <NextTitle next={summary.next} /> : null}
        </>
      )}
    </TrackingCard>
  );
}

interface ProgressCardProps {
  tmdbId: number;
  mainGroup: CreditGroup | null;
}

export function ProgressCard({ tmdbId, mainGroup }: ProgressCardProps) {
  const { data, isPending } = usePersonProgress(tmdbId);

  if (isPending) return <ProgressCardSkeleton />;
  const summary = data ? summarizeProgress(data, mainGroup) : undefined;
  return summary ? <ProgressSummaryCard summary={summary} /> : null;
}
