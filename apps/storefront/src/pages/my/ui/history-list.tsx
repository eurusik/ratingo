'use client';

import { useState } from 'react';
import { ExternalLink, Star, Trash2 } from 'lucide-react';
import { pluralize } from '@ratingo/web-core/lib';
import { IMPORT_ROUTE, mediaRoute } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { mediaIdentity } from '@/entities/media';
import { capitalizeFirst, isSearchQuery, useClientNow, useRevealedRows } from '@/shared/lib';
import {
  EmptyState,
  ListSearch,
  MediaRow,
  SegmentedFilter,
  ShowMore,
  type RowMenuItem,
} from '@/shared/ui';
import { useLibraryCounts } from '@/entities/library';
import type { LibraryActions } from '../model/library-actions';
import { useIsMovedOut } from '../model/library-moves';
import { useHistoryPages, useHistorySearch } from '../model/library-queries';
import { dayHeading } from '../model/history-day-heading';
import {
  groupByMonth,
  matchesQuery,
  type HistoryDay,
  type HistoryRow,
} from '../model/history-months';
import { TYPE_FILTERS, matchesType, type TypeFilter } from '../model/plan-order';
import {
  EmptyList,
  LibraryListSkeleton,
  ListFailure,
  RowsSkeleton,
  SectionTitle,
} from './list-states';
import { RatingPicker } from './rating-picker';

function monthTitle(key: string, locale: Locale): string {
  const [year, month] = key.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  const isThisYear = year === new Date().getFullYear();
  const title = new Intl.DateTimeFormat(locale, {
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(date);
  return capitalizeFirst(title, locale);
}

function HistoryRowItem({ row, actions }: { row: HistoryRow; actions: LibraryActions }) {
  const { dict } = useTranslation();
  const [isRating, setIsRating] = useState(false);
  const { title } = row;
  const href = mediaRoute(title.type, title.slug);
  const remove: RowMenuItem = {
    id: 'remove',
    label: dict.library.remove,
    swipeLabel: dict.my.actions.delete,
    icon: Trash2,
    onAction: () => actions.removeFromLibrary(title, 'history'),
  };

  return (
    <MediaRow
      href={href}
      title={title.title}
      imageUrl={title.imageUrl}
      identity={mediaIdentity(title, dict)}
      action={
        <RatingPicker
          title={title}
          rating={row.rating}
          isOpen={isRating}
          onOpenChange={setIsRating}
          onRate={(rating) => actions.rate(title, rating, row.rating)}
        />
      }
      menu={{
        label: interpolate(dict.my.actions.more, { title: title.title }),
        items: [
          {
            id: 'rate',
            label: dict.my.actions.changeRating,
            icon: Star,
            onAction: () => setIsRating(true),
          },
          { id: 'open', label: dict.my.actions.open, icon: ExternalLink, href },
        ],
        destructive: remove,
        swipe: [remove],
      }}
    />
  );
}

function daySummary(day: HistoryDay, dict: Dictionary, locale: Locale): string {
  const movies =
    day.movies > 0
      ? interpolate(pluralize(day.movies, dict.my.history.movieCount, locale), {
          count: day.movies,
        })
      : undefined;
  const shows =
    day.shows > 0
      ? interpolate(pluralize(day.shows, dict.my.watching.showCount, locale), { count: day.shows })
      : undefined;
  return [movies, shows].filter(Boolean).join(' · ');
}

interface DayHeaderProps {
  id: string;
  day: HistoryDay;
  now: number;
  isPartial: boolean;
}

function DayHeader({ id, day, now, isPartial }: DayHeaderProps) {
  const { dict, locale } = useTranslation();
  const { label, date } = dayHeading(day.key, now, locale, dict);
  const summary = isPartial ? null : daySummary(day, dict, locale);

  return (
    <h4
      id={id}
      className="mt-2.5 mb-0.5 flex items-baseline justify-between gap-2 border-b border-separator pb-1.5 text-[13px] font-semibold text-muted md:text-sm"
    >
      <span className="flex items-baseline gap-2">
        <span className="text-[15px] font-extrabold text-foreground md:text-base">{label}</span>
        <span>{date}</span>
      </span>
      <span className="tabular-nums">{summary}</span>
    </h4>
  );
}

function useHistoryRows(filter: TypeFilter, query: string) {
  const isMovedOut = useIsMovedOut();
  const isSearching = isSearchQuery(query);
  const pages = useHistoryPages(filter === 'all' ? undefined : filter);
  const search = useHistorySearch(isSearching);
  const source = isSearching
    ? (search.data ?? []).filter(
        (row) => matchesType(row.title.type, filter) && matchesQuery(row, query),
      )
    : (pages.data?.pages.flatMap((page) => page.rows) ?? []);
  const rows = source.filter((row) => !isMovedOut(row.title.mediaItemId, 'history'));
  const reveal = useRevealedRows(rows, `${filter}:${query}`);

  return {
    isSearching,
    pages,
    search,
    rows: isSearching ? reveal.shown : rows,
    more: isSearching
      ? {
          hasMore: reveal.hasMore,
          isLoading: false,
          rearmKey: reveal.shownCount,
          onMore: reveal.showMore,
        }
      : {
          hasMore: pages.hasNextPage,
          isLoading: pages.isFetchingNextPage,
          rearmKey: pages.data?.pages.length ?? 0,
          onMore: () => void pages.fetchNextPage({ cancelRefetch: false }),
        },
  };
}

export function HistoryList({ actions }: { actions: LibraryActions }) {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TypeFilter>('all');
  const counts = useLibraryCounts();
  const history = useHistoryRows(filter, query);
  const { pages, search } = history;

  if (pages.isPending) return <LibraryListSkeleton list="history" />;
  if (pages.isError)
    return <ListFailure onRetry={() => void pages.refetch()} isRetrying={pages.isFetching} />;
  if (filter === 'all' && !history.isSearching && history.rows.length === 0) {
    return <EmptyList {...dict.my.history.empty} href={IMPORT_ROUTE} />;
  }

  const total = counts?.completed ?? history.rows.length;
  const months = groupByMonth(history.rows);
  const lastMonth = months.at(-1)?.key;
  const lastDay = months.at(-1)?.days.at(-1)?.key;
  const hasMorePages = history.more.hasMore;
  const renderResults = () => {
    if (history.isSearching && search.isPending) return <RowsSkeleton action="pill" />;
    if (history.isSearching && search.isError) {
      return <ListFailure onRetry={() => void search.refetch()} isRetrying={search.isFetching} />;
    }
    if (history.rows.length === 0) {
      return (
        <EmptyState
          title={interpolate(dict.my.search.noMatches, { query })}
          text={dict.my.search.noMatchesText}
        />
      );
    }
    return months.map((month) => (
      <section key={month.key} aria-labelledby={`month-${month.key}`}>
        <SectionTitle id={`month-${month.key}`}>
          {monthTitle(month.key, locale)}
          {month.key === lastMonth && hasMorePages ? null : (
            <span className="text-sm font-semibold text-muted tabular-nums">
              {month.rows.length}
            </span>
          )}
        </SectionTitle>
        {month.days.map((day) => (
          <div key={day.key} className="flex flex-col">
            <DayHeader
              id={`day-${day.key}`}
              day={day}
              now={now}
              isPartial={day.key === lastDay && hasMorePages}
            />
            <ul aria-labelledby={`day-${day.key}`} className="flex flex-col">
              {day.rows.map((row) => (
                <li key={row.title.mediaItemId}>
                  <HistoryRowItem row={row} actions={actions} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    ));
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      <ListSearch
        label={dict.my.history.searchLabel}
        placeholder={dict.my.history.search}
        value={query}
        onChange={setQuery}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted tabular-nums md:hidden">
          {interpolate(pluralize(total, dict.my.history.summary, locale), { count: total })}
        </p>
        <SegmentedFilter
          label={dict.my.plan.filterLabel}
          options={TYPE_FILTERS.map((id) => ({ id, label: dict.my.plan.filter[id] }))}
          value={filter}
          onChange={setFilter}
          className="px-0"
        />
      </div>
      {renderResults()}
      <ShowMore
        key={`${filter}:${query}`}
        hasMore={history.more.hasMore}
        isLoading={history.more.isLoading}
        label={dict.my.loadMore}
        loadingLabel={dict.common.loading}
        rearmKey={history.more.rearmKey}
        onMore={history.more.onMore}
      />
    </div>
  );
}
