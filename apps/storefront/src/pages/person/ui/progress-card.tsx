'use client';

import { Meter, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { mediaRoute } from '@/shared/config';
import { interpolate, interpolateNodes, useTranslation } from '@/shared/i18n';
import { ForwardLink, TRACKING_CARD, TrackingCard } from '@/shared/ui';
import type { ProgressLine, ProgressSummary } from '../model/use-person-progress';

const HEADING_ROW = 'flex min-h-[25.5px] items-center gap-2.5';
const OTHER_ROW = 'flex min-h-9 items-center gap-2 text-sm text-muted';
const NEXT_ROW =
  'flex min-h-11 items-center gap-2 border-t border-separator pt-2 text-[13px] text-muted md:min-h-10 md:text-sm';

export function ProgressCardSkeleton({ otherLines }: { otherLines: number }) {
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
      {otherLines > 0 ? (
        <div>
          {Array.from({ length: otherLines }, (_, index) => (
            <div key={index} className={OTHER_ROW}>
              <Skeleton className="h-3.5 w-24 rounded-full" />
              <span className="flex-1" />
              <Skeleton className="h-3 w-10 rounded-full" />
            </div>
          ))}
        </div>
      ) : null}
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

function OtherLines({ lines }: { lines: readonly ProgressLine[] }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;

  return (
    <ul>
      {lines.map(({ group, seen, total }) => (
        <li key={group} className={OTHER_ROW}>
          <span className="min-w-0 flex-1 truncate">{dict.person.groups[group]}</span>
          <span className="sr-only">{interpolate(labels.label, { seen, total })}</span>
          <span aria-hidden className="shrink-0 text-[13px] tabular-nums">
            {interpolate(labels.count, { seen, total })}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProgressCard({ summary }: { summary: ProgressSummary }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;
  const { main } = summary;
  const counts = { seen: main.seen, total: main.total };

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div className={HEADING_ROW}>
            <h2 id={headingId} className="min-w-0 flex-1 truncate text-[17px] font-extrabold">
              {dict.person.groups[main.group]}
            </h2>
            <span aria-hidden className="shrink-0 text-sm font-semibold text-muted tabular-nums">
              {interpolate(labels.count, counts)}
            </span>
          </div>
          <Meter
            aria-label={interpolate(labels.label, counts)}
            value={main.seen}
            maxValue={main.total}
            size="sm"
          >
            <Meter.Track>
              <Meter.Fill />
            </Meter.Track>
          </Meter>
          {summary.others.length > 0 ? <OtherLines lines={summary.others} /> : null}
          {summary.next ? <NextTitle next={summary.next} /> : null}
        </>
      )}
    </TrackingCard>
  );
}
