'use client';

import { Activity, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { KnownFacesCount, KnownPeopleScope } from '@/features/known-people';
import { interpolate } from '@/shared/i18n';
import { formatCompactCount, toSearchQuery, type SearchQuery } from '@/shared/lib';
import { EmptyState, ListSearch, SECTION_COUNT, SectionHeader } from '@/shared/ui';
import type { CreditLabels } from '../model/credit-labels';
import {
  toCreditGroups,
  type CreditGroup,
  type ListGroup,
  type TitleCredits,
} from '../model/credit-groups';
import { searchRows, toSearchableRows, type RowMatch } from '../model/credit-search';
import { CreditFold } from './credit-fold';
import { CreditList, PagedCreditList } from './credit-list';
import type { CreditListLayout } from './credit-list-layout';
import { useCreditLabels } from './use-credit-labels';

const NARROW_COLUMN = 'md:max-w-180';

function GroupList({
  group,
  layout,
  isPaged,
  labels,
}: {
  group: ListGroup;
  layout: CreditListLayout;
  isPaged: boolean;
  labels: CreditLabels;
}) {
  const headingId = `credits-${group.id}`;
  const items = group.rows.map((row) => ({ row }));

  return (
    <section
      aria-labelledby={headingId}
      className={cn('flex flex-col gap-1', layout === 'single' && NARROW_COLUMN)}
    >
      <div className="-mx-4 md:mx-0">
        <SectionHeader
          id={headingId}
          title={
            <span className="block truncate">
              {group.title}
              <span className={SECTION_COUNT}>
                {formatCompactCount(labels.locale, group.rows.length)}
                <KnownFacesCount
                  amongTmdbIds={group.rows.map((row) => row.tmdbId)}
                  className="ms-1.5"
                />
              </span>
            </span>
          }
          caption={group.caption}
        />
      </div>
      {isPaged ? (
        <PagedCreditList items={items} layout={layout} resetKey={group.id} />
      ) : (
        <CreditList items={items} layout={layout} />
      )}
    </section>
  );
}

function CreditGroups({ groups, labels }: { groups: CreditGroup[]; labels: CreditLabels }) {
  return groups.map((group, index) =>
    group.kind === 'fold' ? (
      <CreditFold key={group.id} group={group} className={cn('mt-2', NARROW_COLUMN)} />
    ) : (
      <GroupList
        key={group.id}
        group={group}
        layout={index === 0 ? 'columns' : 'single'}
        isPaged={index === groups.length - 1}
        labels={labels}
      />
    ),
  );
}

function useCreditMatches(groups: CreditGroup[], query: SearchQuery | null): RowMatch[] | null {
  const isSearching = query !== null;
  const searchable = useMemo(
    () => (isSearching ? toSearchableRows(groups) : []),
    [groups, isSearching],
  );
  return useMemo(() => (query ? searchRows(searchable, query) : null), [searchable, query]);
}

function foundLabel(count: number, { copy, locale }: CreditLabels): string {
  return interpolate(pluralize(count, copy.search.found, locale), { count });
}

function emptyTitle(rawQuery: string, { copy }: CreditLabels): string {
  return interpolate(copy.search.emptyTitle, { query: rawQuery.trim() });
}

function searchStatus(matches: RowMatch[] | null, rawQuery: string, labels: CreditLabels): string {
  if (matches === null) return '';
  return matches.length > 0 ? foundLabel(matches.length, labels) : emptyTitle(rawQuery, labels);
}

interface SearchResultsProps {
  matches: RowMatch[];
  query: SearchQuery;
  rawQuery: string;
  labels: CreditLabels;
}

function SearchResults({ matches, query, rawQuery, labels }: SearchResultsProps) {
  return (
    <div className={cn('flex flex-col gap-2', NARROW_COLUMN)}>
      {matches.length > 0 ? (
        <>
          <p aria-hidden className="text-[13px] text-muted">
            {foundLabel(matches.length, labels)}
          </p>
          <PagedCreditList items={matches} layout="single" resetKey={query.folded} />
        </>
      ) : (
        <EmptyState title={emptyTitle(rawQuery, labels)} text={labels.copy.search.emptyText} />
      )}
    </div>
  );
}

interface CreditsBoardProps {
  mediaItemId: string;
  credits: TitleCredits;
  tabs: ReactNode;
}

export function CreditsBoard({ mediaItemId, credits, tabs }: CreditsBoardProps) {
  const labels = useCreditLabels();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const searchQuery = useMemo(() => toSearchQuery(deferredQuery), [deferredQuery]);
  const groups = useMemo(() => toCreditGroups(credits, labels), [credits, labels]);
  const matches = useCreditMatches(groups, searchQuery);
  const search = labels.copy.search[credits.kind === 'crew' ? 'crew' : 'cast'];

  if (groups.length === 0) {
    return (
      <>
        {tabs}
        <EmptyState {...labels.copy.empty} />
      </>
    );
  }

  return (
    <KnownPeopleScope mediaItemId={mediaItemId}>
      <div className="flex flex-col gap-4 md:gap-7">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          {tabs}
          <div className="md:ms-auto md:w-full md:max-w-105">
            <ListSearch
              label={search.label}
              placeholder={search.placeholder}
              value={query}
              onChange={setQuery}
            />
          </div>
        </div>
        <p role="status" className="sr-only">
          {searchStatus(matches, deferredQuery, labels)}
        </p>
        {searchQuery && matches ? (
          <SearchResults
            matches={matches}
            query={searchQuery}
            rawQuery={deferredQuery}
            labels={labels}
          />
        ) : null}
        <Activity mode={searchQuery ? 'hidden' : 'visible'}>
          <CreditGroups groups={groups} labels={labels} />
        </Activity>
      </div>
    </KnownPeopleScope>
  );
}
