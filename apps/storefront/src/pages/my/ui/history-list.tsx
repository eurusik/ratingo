'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ExternalLink, Star, Trash2 } from 'lucide-react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { IMPORT_ROUTE, mediaRoute } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { mediaIdentity } from '@/entities/media';
import { capitalizeFirst, useClientNow, useSearchTerm } from '@/shared/lib';
import {
  ListSearch,
  MediaRow,
  SwitchedReveal,
  RowStatus,
  SegmentedFilter,
  ShowMore,
  type RowMenuItem,
} from '@/shared/ui';
import { useLibraryCounts } from '@/entities/library';
import { alsoKnownAsNote } from '../model/library-search';
import type { LibraryActions } from '../model/library-actions';
import { useIsMovedOut } from '../model/library-moves';
import { useHistoryPages } from '../model/library-queries';
import { dayHeading } from '../model/history-day-heading';
import { watchedOnDate } from '../model/history-watched-on';
import { groupByMonth, type HistoryDay, type HistoryRow } from '../model/history-months';
import { useImportReviewSummary } from '../model/import-review-hint-queries';
import { TYPE_FILTERS, type TypeFilter } from '../model/plan-order';
import {
  EmptyList,
  LateRows,
  LibraryListSkeleton,
  ListFailure,
  MatchCount,
  SectionTitle,
} from './list-states';
import { ImportReviewHint } from './import-review-hint';
import { NoTitleMatches } from './no-title-matches';
import { RatingPicker } from './rating-picker';
import { StatsCard } from './stats-card';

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

function repeatedTitlesOf(rows: readonly HistoryRow[]): ReadonlySet<string> {
  return new Set(rows.filter(isRepeat).map(({ title }) => title.mediaItemId));
}

function isRepeat({ viewingNumber }: HistoryRow): boolean {
  return viewingNumber > 1;
}

function foundRowStatus(row: HistoryRow, date: string, dict: Dictionary): string {
  const { watchedOn, repeatOn } = dict.my.history;
  return isRepeat(row)
    ? interpolate(repeatOn, { number: row.viewingNumber, date })
    : interpolate(watchedOn, { date });
}

interface HistoryRowItemProps {
  row: HistoryRow;
  isOneOfSeveral: boolean;
  actions: LibraryActions;
  status?: ReactNode;
}

function HistoryRowItem({ row, isOneOfSeveral, actions, status }: HistoryRowItemProps) {
  const { dict } = useTranslation();
  const [isRating, setIsRating] = useState(false);
  const { title } = row;
  const href = mediaRoute(title.type, title.slug);
  const isFirstOfShow = title.type === 'show' && !isRepeat(row);
  const removesViewing = isOneOfSeveral && !isFirstOfShow;
  const remove: RowMenuItem = {
    id: 'remove',
    label: removesViewing ? dict.my.actions.removeViewing : dict.library.remove,
    swipeLabel: removesViewing ? dict.my.actions.removeViewingShort : dict.my.actions.delete,
    icon: Trash2,
    onAction: () =>
      removesViewing ? actions.removeViewing(row) : actions.removeFromLibrary(title, 'history'),
  };

  return (
    <MediaRow
      href={href}
      title={title.title}
      note={alsoKnownAsNote(title, dict)}
      imageUrl={title.imageUrl}
      identity={mediaIdentity(title, dict)}
      status={status}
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
        swipe: isOneOfSeveral && isFirstOfShow ? undefined : [remove],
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
  const term = useSearchTerm(query);
  const pages = useHistoryPages(filter === 'all' ? undefined : filter, term);
  const loaded = pages.data?.pages.flatMap((page) => page.rows) ?? [];
  const rows = loaded.filter(
    ({ title, viewingId }) =>
      !isMovedOut(title.mediaItemId, 'history') && !isMovedOut(viewingId, 'history'),
  );
  const serverTotal = pages.data?.pages[0]?.total ?? loaded.length;

  return {
    term,
    pages,
    rows,
    matches: pages.hasNextPage
      ? Math.max(0, serverTotal - (loaded.length - rows.length))
      : rows.length,
    repeatedTitles: repeatedTitlesOf(rows),
    isUpdating: pages.isPlaceholderData,
    more: {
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
  const resultsRef = useRef<HTMLDivElement>(null);
  const counts = useLibraryCounts();
  const history = useHistoryRows(filter, query);
  const reviewSummary = useImportReviewSummary();
  const { pages, term } = history;

  if (pages.isPending || reviewSummary.isLoading) return <LibraryListSkeleton list="history" />;
  const failure = (
    <ListFailure onRetry={() => void pages.refetch()} isRetrying={pages.isFetching} />
  );
  if (pages.isError && term === undefined) return failure;
  const hasNoRows = history.rows.length === 0;
  if (filter === 'all' && term === undefined && hasNoRows && !history.isUpdating) {
    return (
      <div className="flex flex-1 flex-col gap-3">
        <ImportReviewHint />
        <EmptyList mascot="box" {...dict.my.history.empty} href={IMPORT_ROUTE} />
      </div>
    );
  }

  const total = counts?.completed ?? history.rows.length;
  const months = groupByMonth(history.rows);
  const lastMonth = months.at(-1)?.key;
  const lastDay = months.at(-1)?.days.at(-1)?.key;
  const hasMorePages = history.more.hasMore;
  const searchAllTypes = () => {
    setFilter('all');
    resultsRef.current?.focus();
  };
  const renderResults = () => {
    if (pages.isError) return failure;
    if (hasNoRows && history.isUpdating) return <LateRows action="pill" />;
    if (hasNoRows) {
      return (
        <NoTitleMatches
          filter={filter}
          term={term}
          filterCopy={dict.my.history.filterEmpty}
          onSearchAll={searchAllTypes}
        />
      );
    }
    if (term !== undefined) {
      return (
        <ul aria-label={dict.search.results} className="flex flex-col">
          {history.rows.map((row) => {
            const date = watchedOnDate(row.watchedAt, locale, now);
            const status = date ? foundRowStatus(row, date, dict) : undefined;
            return (
              <li key={row.viewingId}>
                <HistoryRowItem
                  row={row}
                  isOneOfSeveral={history.repeatedTitles.has(row.title.mediaItemId)}
                  actions={actions}
                  status={status ? <RowStatus>{status}</RowStatus> : undefined}
                />
              </li>
            );
          })}
        </ul>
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
                <li key={row.viewingId}>
                  <HistoryRowItem
                    row={row}
                    isOneOfSeveral={history.repeatedTitles.has(row.title.mediaItemId)}
                    actions={actions}
                    status={
                      isRepeat(row) ? (
                        <RowStatus>
                          {interpolate(dict.my.history.repeat, { number: row.viewingNumber })}
                        </RowStatus>
                      ) : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    ));
  };

  return (
    <SwitchedReveal className="flex flex-1 flex-col gap-3">
      <ImportReviewHint />
      <StatsCard />
      <ListSearch
        label={dict.my.history.searchLabel}
        placeholder={dict.my.history.search}
        value={query}
        onChange={setQuery}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 md:flex-row-reverse md:justify-end md:gap-4">
        {term === undefined ? (
          <p className="text-sm text-muted tabular-nums md:hidden">
            {interpolate(pluralize(total, dict.my.titleCount, locale), { count: total })}
          </p>
        ) : (
          <MatchCount count={history.matches} isUpdating={history.isUpdating} />
        )}
        <SegmentedFilter
          label={dict.my.plan.filterLabel}
          options={TYPE_FILTERS.map((id) => ({ id, label: dict.my.plan.filter[id] }))}
          value={filter}
          onChange={setFilter}
          className="px-0"
        />
      </div>
      <div
        ref={resultsRef}
        tabIndex={-1}
        aria-busy={history.isUpdating}
        className={cn(
          'flex flex-col gap-3 outline-none transition-opacity',
          history.isUpdating && 'opacity-60',
        )}
      >
        {renderResults()}
      </div>
      <ShowMore
        key={`${filter}:${term ?? ''}`}
        hasMore={history.more.hasMore}
        isLoading={history.more.isLoading}
        label={dict.my.loadMore}
        loadingLabel={dict.common.loading}
        rearmKey={history.more.rearmKey}
        onMore={history.more.onMore}
      />
    </SwitchedReveal>
  );
}
