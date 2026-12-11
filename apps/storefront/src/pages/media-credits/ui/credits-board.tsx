'use client';

import { Activity, useDeferredValue, useMemo, type ReactNode } from 'react';
import { pluralize } from '@ratingo/web-core/lib';
import { KnownPeopleScope } from '@/features/known-people';
import { interpolate } from '@/shared/i18n';
import { toSearchQuery, useRememberedState, type SearchQuery } from '@/shared/lib';
import { EmptyState, ListSearch, STICKY_TOOLBAR, SectionHeader } from '@/shared/ui';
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
import { useCreditLabels } from './use-credit-labels';

interface GroupListProps {
  group: ListGroup;
  isPaged: boolean;
  isOnlyGroup: boolean;
}

function GroupList({ group, isPaged, isOnlyGroup }: GroupListProps) {
  const headingId = `credits-${group.id}`;
  const items = group.rows.map((row) => ({ row }));

  return (
    <section
      aria-labelledby={isOnlyGroup ? undefined : headingId}
      aria-label={isOnlyGroup ? group.title : undefined}
      className="flex flex-col gap-1"
    >
      {isOnlyGroup ? null : (
        <div className="-mx-4 md:mx-0">
          <SectionHeader id={headingId} title={group.title} caption={group.caption} />
        </div>
      )}
      {isPaged ? (
        <PagedCreditList
          items={items}
          layout="card"
          resetKey={group.id}
          memorySlot={`credits-rows-${group.id}`}
        />
      ) : (
        <CreditList items={items} layout="card" />
      )}
    </section>
  );
}

function CreditGroups({ groups }: { groups: CreditGroup[] }) {
  return groups.map((group, index) =>
    group.kind === 'fold' ? (
      <CreditFold key={group.id} group={group} className="mt-2" />
    ) : (
      <GroupList
        key={group.id}
        group={group}
        isPaged={index === groups.length - 1}
        isOnlyGroup={groups.length === 1}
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
    <div className="flex flex-col gap-2">
      {matches.length > 0 ? (
        <>
          <p aria-hidden className="text-[13px] text-muted">
            {foundLabel(matches.length, labels)}
          </p>
          <PagedCreditList
            items={matches}
            layout="card"
            resetKey={query.folded}
            memorySlot="credits-search-rows"
          />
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
  const [query, setQuery] = useRememberedState('credits-query', '');
  const deferredQuery = useDeferredValue(query);
  const searchQuery = useMemo(() => toSearchQuery(deferredQuery), [deferredQuery]);
  const groups = useMemo(() => toCreditGroups(credits, labels), [credits, labels]);
  const matches = useCreditMatches(groups, searchQuery);
  const search = labels.copy.search[credits.kind === 'crew' ? 'crew' : 'cast'];

  if (groups.length === 0) {
    return (
      <>
        <div className={STICKY_TOOLBAR}>{tabs}</div>
        <EmptyState {...labels.copy.empty} />
      </>
    );
  }

  return (
    <KnownPeopleScope mediaItemId={mediaItemId}>
      <div className="flex flex-col gap-3">
        <div className={STICKY_TOOLBAR}>{tabs}</div>
        <ListSearch
          label={search.label}
          placeholder={search.placeholder}
          value={query}
          onChange={setQuery}
        />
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
          <div className="flex flex-col gap-5 md:gap-8">
            <CreditGroups groups={groups} />
          </div>
        </Activity>
      </div>
    </KnownPeopleScope>
  );
}
