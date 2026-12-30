'use client';

import { useState } from 'react';
import type { RevisionFilter } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { useSearchTerm } from '@/shared/lib';
import {
  EmptyPage,
  ListSearch,
  ListSearchSkeleton,
  SegmentedFilter,
  SegmentedFilterSkeleton,
} from '@/shared/ui';
import { useRevisionPages } from '../model/revision-queries';
import { useAskedSearch } from '../model/use-asked-search';
import { ModerationShell, SectionChips, useSectionHeader } from './moderation-shell';
import { RevisionList, RevisionListSkeleton } from './revision-list';
import { StartCard } from './start-card';

const FILTERS = ['all', 'reverted'] as const satisfies RevisionFilter[];

const FILTER_WIDTHS = ['w-13', 'w-25.5'] as const;

function ChangesSkeleton() {
  return (
    <>
      <SectionChips current="changes" />
      <StartCard />
      <ListSearchSkeleton />
      <SegmentedFilterSkeleton widths={FILTER_WIDTHS} />
      <RevisionListSkeleton />
    </>
  );
}

function NoChanges({ filter, isSearch }: { filter: RevisionFilter; isSearch: boolean }) {
  const { dict } = useTranslation();
  const { empty, noneReverted, notFound } = dict.moderation.changes;
  if (isSearch) return <EmptyPage mascot="search" {...notFound} />;
  return <EmptyPage mascot="stamp" {...(filter === 'reverted' ? noneReverted : empty)} />;
}

function Changes({ asked, onType }: { asked: string; onType: () => void }) {
  const { dict } = useTranslation();
  const copy = dict.moderation.changes;
  const [query, setQuery] = useState(asked);
  const [filter, setFilter] = useState<RevisionFilter>('all');
  const term = useSearchTerm(query);
  const pages = useRevisionPages({ filter, search: term });

  return (
    <>
      <SectionChips current="changes" />
      <StartCard />
      <ListSearch
        label={copy.searchLabel}
        placeholder={copy.search}
        value={query}
        onChange={(typed) => {
          setQuery(typed);
          onType();
        }}
      />
      <SegmentedFilter
        label={copy.filterLabel}
        options={FILTERS.map((id) => ({ id, label: copy.filter[id] }))}
        value={filter}
        onChange={setFilter}
        className="px-0"
      />
      <RevisionList
        listKey={`${filter}:${term ?? ''}`}
        pages={pages}
        empty={<NoChanges filter={filter} isSearch={term !== undefined} />}
      />
    </>
  );
}

export function ChangesView() {
  const { search, visit, forget } = useAskedSearch();

  return (
    <ModerationShell
      section="changes"
      header={useSectionHeader('changes')}
      skeleton={<ChangesSkeleton />}
    >
      <Changes key={visit} asked={search} onType={forget} />
    </ModerationShell>
  );
}

export function ChangesViewSkeleton() {
  return (
    <ModerationShell
      section="changes"
      header={useSectionHeader('changes')}
      skeleton={<ChangesSkeleton />}
    >
      <ChangesSkeleton />
    </ModerationShell>
  );
}
