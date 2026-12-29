'use client';

import { useId } from 'react';
import { Skeleton } from '@heroui/react';
import type { RoleEvent } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { formatMoment, useClientNow } from '@/shared/lib';
import { Reveal, SectionError } from '@/shared/ui';
import { useRoleHistory } from '../model/team-queries';

const SKELETON_WIDTHS = ['w-3/5', 'w-1/2', 'w-2/3'] as const;

const CARD = 'flex flex-col divide-y divide-separator rounded-3xl bg-surface px-4 py-1';

const LINE = 'flex min-h-12 items-center justify-between gap-3 py-2 text-sm';

type HistoryCopy = Dictionary['moderation']['team']['history'];

function eventText({ action, actor, person }: RoleEvent, copy: HistoryCopy): string {
  return interpolate(copy[action], {
    actor: actor?.username ?? copy.deletedActor,
    person: person?.username ?? copy.deletedPerson,
  });
}

function HistorySkeleton() {
  return (
    <ul aria-hidden className={CARD}>
      {SKELETON_WIDTHS.map((width) => (
        <li key={width} className={LINE}>
          <Skeleton className={`h-4 rounded-md ${width}`} />
          <Skeleton className="h-4 w-16 rounded-md" />
        </li>
      ))}
    </ul>
  );
}

function Events({ events }: { events: readonly RoleEvent[] }) {
  const { dict, locale } = useTranslation();
  const now = useClientNow();

  return (
    <Reveal>
      <ul className={CARD}>
        {events.map((event) => (
          <li key={event.id} className={LINE}>
            <span className="min-w-0 wrap-anywhere">
              {eventText(event, dict.moderation.team.history)}
            </span>
            <span className="shrink-0 text-muted">
              {formatMoment(event.createdAt, now, locale)}
            </span>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

export function RoleHistory() {
  const { dict } = useTranslation();
  const copy = dict.moderation.team.history;
  const history = useRoleHistory();
  const headingId = useId();

  if (history.data?.events.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="mt-4 flex flex-col gap-2">
      <h2 id={headingId} className="text-lg font-extrabold tracking-tight">
        {copy.title}
      </h2>
      {history.isPending ? <HistorySkeleton /> : null}
      {history.data ? <Events events={history.data.events} /> : null}
      {history.isError && !history.data ? (
        <SectionError
          title={copy.failed}
          onRetry={() => void history.refetch()}
          isRetrying={history.isFetching}
        />
      ) : null}
    </section>
  );
}
