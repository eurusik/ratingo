'use client';

import { useId, useState } from 'react';
import { Chip, buttonVariants } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { UserMediaState } from '@/shared/api';
import { BROWSE_ROUTE } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { useClientNow, useRevealedRows, useSearchTerm } from '@/shared/lib';
import {
  EmptyState,
  ForwardLink,
  ListSearch,
  MASCOT_CARD_ACTION,
  MascotCard,
  SegmentedFilter,
  ShowMore,
} from '@/shared/ui';
import type { LibraryActions } from '../model/library-actions';
import { useIsMovedOut } from '../model/library-moves';
import { useShelfLists, useWatchingLists } from '../model/library-queries';
import { byRelevance } from '../model/library-search';
import { titleOf } from '../model/library-title';
import {
  WATCHING_FILTERS,
  filterCounts,
  groupByKind,
  groupByKindInOrder,
  visibleWatchingItems,
  watchingItems,
  type ShelfRow,
  type WatchingFilter,
  type WatchingGroup,
  type WatchingItem,
  type WatchingKind,
} from '../model/watching-filters';
import { useOpeningFilter } from '../model/use-opening-filter';
import { splitWatching } from '../model/watching-sections';
import { LibraryListSkeleton, ListFailure, MatchCount, SectionTitle } from './list-states';
import { ShelfRowItem } from './shelf-list';
import { FreshEpisodeRow, NextEpisodeRow, WaitingRowItem } from './watching-rows';

const GROUP_TITLE: Record<WatchingKind, (dict: Dictionary) => string> = {
  fresh: (dict) => dict.my.watching.fresh,
  next: (dict) => dict.my.watching.next,
  waiting: (dict) => dict.my.watching.waiting,
  paused: (dict) => dict.my.lists.paused,
  dropped: (dict) => dict.my.lists.dropped,
};

function shelfRows(kind: ShelfRow['kind'], items: readonly UserMediaState[]): ShelfRow[] {
  return items.flatMap((item) =>
    item.mediaSummary ? [{ kind, title: titleOf(item.mediaItemId, item.mediaSummary) }] : [],
  );
}

function useWatchingItems(term: string | undefined) {
  const now = useClientNow();
  const isMovedOut = useIsMovedOut();
  const { watching, caughtUp, recent } = useWatchingLists(term);
  const { paused, dropped } = useShelfLists(term);
  const required = [watching, caughtUp, paused, dropped];
  const isShownIn = (list: 'watching' | 'paused' | 'dropped') => (item: UserMediaState) =>
    !isMovedOut(item.mediaItemId, list);

  const sections = splitWatching(
    (watching.data ?? []).filter(isShownIn('watching')),
    (caughtUp.data ?? []).filter(isShownIn('watching')),
    recent.data,
    now,
  );
  const items = watchingItems(sections, {
    paused: shelfRows('paused', (paused.data ?? []).filter(isShownIn('paused'))),
    dropped: shelfRows('dropped', (dropped.data ?? []).filter(isShownIn('dropped'))),
  });

  return {
    now,
    items,
    isPending: required.some((query) => query.isPending),
    isUpdating: required.some((query) => query.isPlaceholderData),
    isError: required.some((query) => query.isError),
    retry: () => required.forEach((query) => void query.refetch()),
  };
}

interface ItemProps {
  item: WatchingItem;
  actions: LibraryActions;
  now: number;
}

function WatchingRow({ item, actions, now }: ItemProps) {
  if (item.kind === 'fresh') return <FreshEpisodeRow row={item} actions={actions} now={now} />;
  if (item.kind === 'next') return <NextEpisodeRow row={item} actions={actions} />;
  if (item.kind === 'waiting') return <WaitingRowItem row={item} actions={actions} now={now} />;
  return <ShelfRowItem row={item} actions={actions} />;
}

interface GroupProps {
  group: WatchingGroup;
  hasTitle: boolean;
  listLabel: string;
  freshCount: number;
  actions: LibraryActions;
  now: number;
}

function Group({ group, hasTitle, listLabel, freshCount, actions, now }: GroupProps) {
  const { dict } = useTranslation();
  const headingId = useId();
  const rows = (
    <ul
      aria-labelledby={hasTitle ? headingId : undefined}
      aria-label={hasTitle ? undefined : listLabel}
      className="flex flex-col"
    >
      {group.rows.map((item) => (
        <li key={`${item.kind}:${item.title.mediaItemId}`}>
          <WatchingRow item={item} actions={actions} now={now} />
        </li>
      ))}
    </ul>
  );
  if (!hasTitle) return rows;

  return (
    <section aria-labelledby={headingId}>
      <SectionTitle id={headingId}>
        {GROUP_TITLE[group.kind](dict)}
        {group.kind === 'fresh' ? (
          <Chip size="sm" variant="soft" color="accent" className="tabular-nums">
            {freshCount}
          </Chip>
        ) : null}
      </SectionTitle>
      {rows}
    </section>
  );
}

const CARD_AREA = 'flex flex-1 flex-col justify-center py-8';

function NothingWatched() {
  const { dict } = useTranslation();
  const { title, text, action } = dict.my.watching.empty;

  return (
    <div className={CARD_AREA}>
      <MascotCard mascot="curious" title={title} titleAs="h3" text={text}>
        <ForwardLink
          href={BROWSE_ROUTE}
          className={cn(buttonVariants({ variant: 'primary' }), MASCOT_CARD_ACTION)}
        >
          {action}
        </ForwardLink>
      </MascotCard>
    </div>
  );
}

function NoRows({ filter, term }: { filter: WatchingFilter; term: string | undefined }) {
  const { dict } = useTranslation();
  if (term !== undefined) {
    return (
      <EmptyState
        title={interpolate(dict.my.search.noMatches, { query: term })}
        text={dict.my.search.noMatchesAnywhereText}
      />
    );
  }
  if (filter === 'episodes') {
    return (
      <div className={CARD_AREA}>
        <MascotCard mascot="calm" titleAs="h3" {...dict.my.watching.filterEmpty.episodes} />
      </div>
    );
  }
  return <EmptyState {...dict.my.watching.filterEmpty[filter]} />;
}

interface WatchingListProps {
  actions: LibraryActions;
  initialFilter?: WatchingFilter;
}

export function WatchingList({ actions, initialFilter }: WatchingListProps) {
  const { dict } = useTranslation();
  const [query, setQuery] = useState('');
  const [chosenFilter, setChosenFilter] = useState(initialFilter);
  const term = useSearchTerm(query);
  const isSearching = term !== undefined;
  const { now, items, isPending, isUpdating, isError, retry } = useWatchingItems(term);
  const counts = filterCounts(items);
  const openingFilter = useOpeningFilter(counts);
  const filter = chosenFilter ?? openingFilter;
  const resetKey = `${filter}:${term ?? ''}`;
  const filtered = visibleWatchingItems(items, { filter, isSearching });
  const visible = isSearching ? byRelevance(filtered, (item) => item.title) : filtered;
  const reveal = useRevealedRows(visible, resetKey);

  if (isPending) return <LibraryListSkeleton list="watching" />;
  if (isError && !isSearching) return <ListFailure onRetry={retry} />;
  if (!isSearching && items.length === 0) {
    return <NothingWatched />;
  }

  const freshCount = visible.filter((item) => item.kind === 'fresh').length;
  const groups = isSearching ? groupByKindInOrder(reveal.shown) : groupByKind(reveal.shown);
  const hasTitles = isSearching || filter !== 'waiting';

  return (
    <div className="flex flex-1 flex-col gap-3">
      <ListSearch
        label={dict.my.watching.searchLabel}
        placeholder={dict.my.watching.search}
        value={query}
        onChange={setQuery}
      />
      <SegmentedFilter
        label={dict.my.watching.filterLabel}
        options={WATCHING_FILTERS.filter(
          (id) => isSearching || counts[id] > 0 || id === filter,
        ).map((id) => ({
          id,
          label: dict.my.watching.filter[id],
          count: isSearching ? undefined : counts[id],
        }))}
        value={filter}
        onChange={setChosenFilter}
        isDisabled={isSearching}
        isScrollable
      />
      {isSearching ? <MatchCount count={visible.length} isUpdating={isUpdating} /> : null}
      {isError ? (
        <ListFailure onRetry={retry} />
      ) : groups.length === 0 ? (
        <NoRows filter={filter} term={term} />
      ) : (
        <div
          aria-busy={isUpdating}
          className={cn('flex flex-col transition-opacity', isUpdating && 'opacity-60')}
        >
          {groups.map((group) => (
            <Group
              key={group.kind}
              group={group}
              hasTitle={hasTitles}
              listLabel={dict.my.watching.filter[filter]}
              freshCount={freshCount}
              actions={actions}
              now={now}
            />
          ))}
        </div>
      )}
      <ShowMore
        key={resetKey}
        hasMore={reveal.hasMore}
        label={dict.my.loadMore}
        loadingLabel={dict.common.loading}
        rearmKey={reveal.shownCount}
        onMore={reveal.showMore}
      />
    </div>
  );
}
