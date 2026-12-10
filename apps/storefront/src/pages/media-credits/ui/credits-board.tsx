'use client';

import { Activity, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { cn, pluralize } from '@ratingo/web-core/lib';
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
import { searchRows, toSearchableRows } from '../model/credit-search';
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
            <>
              {group.title}
              <span className={SECTION_COUNT}>
                {formatCompactCount(labels.locale, group.rows.length)}
              </span>
            </>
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

interface SearchResultsProps {
  groups: CreditGroup[];
  query: SearchQuery;
  rawQuery: string;
  labels: CreditLabels;
}

function SearchResults({ groups, query, rawQuery, labels }: SearchResultsProps) {
  const searchable = useMemo(() => toSearchableRows(groups), [groups]);
  const matches = useMemo(() => searchRows(searchable, query), [searchable, query]);
  const { copy, locale } = labels;

  return (
    <div className={cn('flex flex-col gap-2', NARROW_COLUMN)}>
      <div role="status">
        {matches.length > 0 ? (
          <p className="text-[13px] text-muted">
            {interpolate(pluralize(matches.length, copy.search.found, locale), {
              count: matches.length,
            })}
          </p>
        ) : (
          <EmptyState
            title={interpolate(copy.search.emptyTitle, { query: rawQuery.trim() })}
            text={copy.search.emptyText}
          />
        )}
      </div>
      {matches.length > 0 ? (
        <PagedCreditList items={matches} layout="single" resetKey={query.folded} />
      ) : null}
    </div>
  );
}

interface CreditsBoardProps {
  credits: TitleCredits;
  tabs: ReactNode;
}

export function CreditsBoard({ credits, tabs }: CreditsBoardProps) {
  const labels = useCreditLabels();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const searchQuery = useMemo(() => toSearchQuery(deferredQuery), [deferredQuery]);
  const groups = useMemo(() => toCreditGroups(credits, labels), [credits, labels]);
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
      {searchQuery ? (
        <SearchResults
          groups={groups}
          query={searchQuery}
          rawQuery={deferredQuery}
          labels={labels}
        />
      ) : null}
      <Activity mode={searchQuery ? 'hidden' : 'visible'}>
        <CreditGroups groups={groups} labels={labels} />
      </Activity>
    </div>
  );
}
