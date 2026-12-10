'use client';

import { Meter, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { mediaRoute } from '@/shared/config';
import { interpolate, interpolateNodes, useTranslation } from '@/shared/i18n';
import { ForwardLink, TRACKING_CARD, TrackingCard } from '@/shared/ui';
import type { ProgressSummary } from '../model/use-person-progress';

const HEADING_ROW = 'flex min-h-[25.5px] items-center gap-2.5';
const NEXT_ROW =
  'flex min-h-11 items-center gap-2 border-t border-separator pt-2 text-[13px] text-muted md:min-h-10 md:text-sm';

export function ProgressCardSkeleton() {
  return (
    <div aria-hidden className={TRACKING_CARD}>
      <div className={HEADING_ROW}>
        <Skeleton className="h-4 w-32 rounded-full" />
        <span className="flex-1" />
        <Skeleton className="h-3.5 w-12 rounded-full" />
      </div>
      <div className="flex h-2 items-end">
        <Skeleton className="h-1 w-full rounded-full" />
      </div>
      <div className={NEXT_ROW}>
        <Skeleton className="h-3.5 w-52 rounded-full" />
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
    <ForwardLink
      href={mediaRoute(next.type, next.slug)}
      className={`${NEXT_ROW} no-underline transition-colors hover:text-foreground`}
    >
      <ChevronRight aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {next.year === undefined
          ? interpolateNodes(labels.nextUndated, { title })
          : interpolateNodes(labels.next, { title, year: next.year })}
      </span>
    </ForwardLink>
  );
}

export function ProgressCard({ summary }: { summary: ProgressSummary }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;
  const counts = { seen: summary.seen, total: summary.total };

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div className={HEADING_ROW}>
            <h2 id={headingId} className="min-w-0 flex-1 truncate text-[17px] font-extrabold">
              {dict.person.groups[summary.group]}
            </h2>
            <span aria-hidden className="shrink-0 text-sm font-semibold text-muted tabular-nums">
              {interpolate(labels.count, counts)}
            </span>
          </div>
          <Meter
            aria-label={interpolate(labels.label, counts)}
            value={summary.seen}
            maxValue={summary.total}
            size="sm"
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
