'use client';

import { useState } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { Revision, RevisionFilter } from '@/shared/api';
import { HOME_ROUTE, moderationChangeRoute } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useClientNow, useSearchTerm } from '@/shared/lib';
import {
  ChipRowSkeleton,
  EmptyPage,
  ListSearch,
  ListSearchSkeleton,
  MEDIA_ROW_POSTER,
  MediaRow,
  Reveal,
  ROW_FRAME,
  RowStatus,
  SectionError,
  SegmentedFilter,
  ShowMore,
} from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import { useRevisionPages } from '../model/revision-queries';
import { revisionByLine, revisionPlace, revisionSummary } from '../model/revision-texts';
import { ModerationShell } from './moderation-shell';

const FILTERS = ['all', 'reverted'] as const satisfies RevisionFilter[];

const SKELETON_ROWS = 8;

const FILTER_WIDTHS = ['w-14', 'w-27'] as const;

function RowsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li key={index} className={ROW_FRAME}>
          <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
            <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5 rounded-md" />
              <Skeleton className="h-3.5 w-2/5 rounded-md" />
              <Skeleton className="h-3.5 w-1/2 rounded-md" />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function ChangesSkeleton() {
  return (
    <>
      <ListSearchSkeleton />
      <ChipRowSkeleton widths={FILTER_WIDTHS} />
      <RowsSkeleton />
    </>
  );
}

function RevisionRow({ revision, now }: { revision: Revision; now: number }) {
  const { dict, locale } = useTranslation();
  const copy = dict.moderation;

  return (
    <MediaRow
      href={moderationChangeRoute(revision.id)}
      title={revisionPlace(revision, copy)}
      identity={<span className="line-clamp-2">{revisionSummary(revision, copy)}</span>}
      note={revisionByLine(revision, copy, now, locale)}
      imageUrl={revision.title.poster?.medium}
      status={revision.isReverted ? <RowStatus>{copy.changes.reverted}</RowStatus> : undefined}
    />
  );
}

function NoChanges({ filter, isSearch }: { filter: RevisionFilter; isSearch: boolean }) {
  const { dict } = useTranslation();
  const { empty, noneReverted, notFound } = dict.moderation.changes;
  if (isSearch) return <EmptyPage mascot="search" {...notFound} />;
  return <EmptyPage mascot="calm" {...(filter === 'reverted' ? noneReverted : empty)} />;
}

function ChangeRows({
  filter,
  pages,
  isSearch,
}: {
  filter: RevisionFilter;
  pages: ReturnType<typeof useRevisionPages>;
  isSearch: boolean;
}) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const copy = dict.moderation.changes;

  if (pages.isError && !pages.data) {
    return (
      <SectionError
        title={copy.failed}
        onRetry={() => void pages.refetch()}
        isRetrying={pages.isFetching}
        className="min-h-80"
      />
    );
  }
  if (!pages.data) return <RowsSkeleton />;

  const revisions = pages.data.pages.flatMap((page) => page.data);
  return (
    <Reveal
      className={cn(
        'flex flex-1 flex-col gap-3 transition-opacity motion-reduce:transition-none',
        pages.isPlaceholderData && 'opacity-60',
      )}
    >
      {revisions.length === 0 ? (
        <NoChanges filter={filter} isSearch={isSearch} />
      ) : (
        <ul className="flex flex-col">
          {revisions.map((revision) => (
            <li key={revision.id}>
              <RevisionRow revision={revision} now={now} />
            </li>
          ))}
        </ul>
      )}
    </Reveal>
  );
}

function Changes() {
  const { dict } = useTranslation();
  const copy = dict.moderation.changes;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RevisionFilter>('all');
  const term = useSearchTerm(query);
  const pages = useRevisionPages(filter, term);

  return (
    <>
      <ListSearch
        label={copy.searchLabel}
        placeholder={copy.search}
        value={query}
        onChange={setQuery}
      />
      <SegmentedFilter
        label={copy.filterLabel}
        options={FILTERS.map((id) => ({ id, label: copy.filter[id] }))}
        value={filter}
        onChange={setFilter}
        className="px-0"
      />
      <PullToRefresh fillsHeight onRefresh={() => pages.refetch()}>
        <div aria-busy={pages.isFetching} className="flex flex-1 flex-col gap-3">
          <ChangeRows filter={filter} pages={pages} isSearch={term !== undefined} />
          <ShowMore
            key={`${filter}:${term ?? ''}`}
            hasMore={pages.hasNextPage && !pages.isPlaceholderData}
            isLoading={pages.isFetchingNextPage}
            label={copy.loadMore}
            loadingLabel={dict.common.loading}
            rearmKey={pages.data?.pages.length ?? 0}
            onMore={() => void pages.fetchNextPage({ cancelRefetch: false })}
          />
        </div>
      </PullToRefresh>
    </>
  );
}

function useChangesHeader() {
  const { dict } = useTranslation();
  const { changes, back } = dict.moderation;
  return { title: changes.title, backHref: HOME_ROUTE, backLabel: back };
}

export function ChangesView() {
  return (
    <ModerationShell header={useChangesHeader()} skeleton={<ChangesSkeleton />}>
      <Changes />
    </ModerationShell>
  );
}

export function ChangesViewSkeleton() {
  return (
    <ModerationShell header={useChangesHeader()} skeleton={<ChangesSkeleton />}>
      <ChangesSkeleton />
    </ModerationShell>
  );
}
