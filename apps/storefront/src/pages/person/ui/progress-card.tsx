'use client';

import { Meter, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { pluralize } from '@ratingo/web-core/lib';
import { mediaRoute } from '@/shared/config';
import { formatNumber, interpolate, interpolateNodes, useTranslation } from '@/shared/i18n';
import {
  ForwardLink,
  MediaRowPoster,
  SHEET_POSTER,
  TRACKING_CARD,
  TrackingCard,
} from '@/shared/ui';
import { trackProgressOpen } from '../model/track-progress';
import type {
  ProgressLine,
  ProgressNext,
  ProgressNextSlot,
  ProgressSummary,
} from '../model/use-person-progress';

const LABEL = 'text-[15px] font-medium text-muted';
const BIG_NUMBER =
  'text-[40px] leading-none font-extrabold tracking-tight text-foreground tabular-nums';
const BIG_UNIT = 'text-[22px] font-bold text-muted';
const NEXT_TILE =
  'flex min-h-tap items-center gap-3 rounded-2xl bg-default/60 p-2.5 no-underline transition-colors hover:bg-default';

export function ProgressCardSkeleton() {
  return (
    <div aria-hidden className={TRACKING_CARD}>
      <div className="flex flex-col gap-1.5">
        <div className="flex h-[23px] items-center">
          <Skeleton className="h-4 w-28 rounded-full" />
        </div>
        <div className="flex h-[43px] items-center">
          <Skeleton className="h-10 w-40 rounded-xl" />
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-default/60 p-2.5">
        <Skeleton className={SHEET_POSTER} />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-3 w-12 rounded-full" />
          <Skeleton className="h-4 w-40 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function useSlotLabel(slot: ProgressNextSlot): string {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;
  if (slot === 'start') return labels.startWith;
  return slot === 'coming' ? labels.comingNext : labels.next;
}

function NextTile({ next }: { next: ProgressNext }) {
  const label = useSlotLabel(next.slot);

  return (
    <ForwardLink
      href={mediaRoute(next.type, next.slug)}
      onClick={() => trackProgressOpen(next)}
      className={NEXT_TILE}
    >
      {next.posterUrl ? (
        <MediaRowPoster imageUrl={next.posterUrl} className={SHEET_POSTER} />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[13px] text-muted">{label}</span>
        <span className="truncate text-base font-bold text-foreground">{next.title}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
    </ForwardLink>
  );
}

function SeenCount({ line }: { line: ProgressLine }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;
  const counts = { seen: line.seen, total: line.total };

  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span aria-hidden className={BIG_NUMBER}>
        {line.seen} <span className={BIG_UNIT}>{interpolate(labels.of, counts)}</span>
      </span>
      <span aria-hidden className="text-[15px] text-muted">
        {labels.seenUnit}
      </span>
      <span className="sr-only">{interpolate(labels.label, counts)}</span>
    </p>
  );
}

function AllSeen({ line }: { line: ProgressLine }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;

  return (
    <p className="flex min-h-[43px] items-center">
      <span aria-hidden className="text-[28px] leading-tight font-extrabold tracking-tight">
        {labels.allSeen}
      </span>
      <span className="sr-only">
        {interpolate(labels.label, { seen: line.seen, total: line.total })}
      </span>
    </p>
  );
}

function MainCount({ summary }: { summary: ProgressSummary }) {
  if (summary.state === 'zero') return <TotalWorks line={summary.main} />;
  return summary.state === 'complete' ? (
    <AllSeen line={summary.main} />
  ) : (
    <SeenCount line={summary.main} />
  );
}

function TotalWorks({ line }: { line: ProgressLine }) {
  const { dict, locale } = useTranslation();
  const forms = line.group === 'acting' ? dict.person.roles : dict.person.credits;

  return (
    <p className={BIG_UNIT}>
      {interpolateNodes(pluralize(line.total, forms, locale), {
        count: <span className={BIG_NUMBER}>{formatNumber(locale, line.total)}</span>,
      })}
    </p>
  );
}

function OtherCounts({ lines }: { lines: readonly ProgressLine[] }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;

  return (
    <ul className="grid grid-cols-2 gap-3 pt-1">
      {lines.map(({ group, seen, total }) => (
        <li key={group} className="flex min-w-0 flex-col gap-0.5">
          <span className={LABEL}>{dict.person.groups[group]}</span>
          <span aria-hidden className="text-2xl leading-tight font-extrabold tabular-nums">
            {seen}{' '}
            <span className="text-[15px] font-bold text-muted">
              {interpolate(labels.of, { total })}
            </span>
          </span>
          <span className="sr-only">{interpolate(labels.label, { seen, total })}</span>
        </li>
      ))}
    </ul>
  );
}

export function ProgressCard({ summary }: { summary: ProgressSummary }) {
  const { dict } = useTranslation();
  const labels = dict.personPage.progress;
  const { main, others, next } = summary;
  const hasSeen = summary.state !== 'zero';

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div className="flex flex-col gap-1.5">
            <h2 id={headingId} className={`truncate ${LABEL}`}>
              {dict.person.groups[main.group]}
            </h2>
            <MainCount summary={summary} />
          </div>
          {hasSeen ? (
            <Meter
              aria-label={interpolate(labels.label, { seen: main.seen, total: main.total })}
              value={main.seen}
              maxValue={main.total}
              size="md"
            >
              <Meter.Track>
                <Meter.Fill />
              </Meter.Track>
            </Meter>
          ) : null}
          {others.length > 0 ? <OtherCounts lines={others} /> : null}
          {next ? <NextTile next={next} /> : null}
        </>
      )}
    </TrackingCard>
  );
}
