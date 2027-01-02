'use client';

import { useRef, useState } from 'react';
import { Chip, Dropdown, Label, type Key } from '@heroui/react';
import {
  ArrowUpDown,
  CheckCheck,
  ExternalLink,
  ListPlus,
  Play,
  Repeat,
  Trash2,
} from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { watchStatusOf } from '@/entities/library';
import { mediaIdentity, ScoreVerdict } from '@/entities/media';
import { BROWSE_ROUTE, mediaRoute, showPickRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { randomUuid, useClientNow, useRevealedRows, useSearchTerm } from '@/shared/lib';
import {
  FadingScrollRow,
  ForwardLink,
  ListSearch,
  MediaRow,
  Reveal,
  RowCheckButton,
  type RowMenuItem,
  RowTextButton,
  SegmentedFilter,
  ShowMore,
} from '@/shared/ui';
import { alsoKnownAsNote, byRelevance } from '../model/library-search';
import type { LibraryActions } from '../model/library-actions';
import { useIsMovedOut } from '../model/library-moves';
import { usePlanList } from '../model/library-queries';
import {
  PLAN_SORTS,
  TYPE_FILTERS,
  orderPlan,
  type PlanRow,
  type PlanSort,
  type TypeFilter,
} from '../model/plan-order';
import { EmptyList, LateRows, LibraryListSkeleton, ListFailure, MatchCount } from './list-states';
import { NoTitleMatches } from './no-title-matches';

const EAGER_ROWS = 3;

const SELECTED_FILTER = '[aria-checked="true"]';

function SortMenu({ sort, onSort }: { sort: PlanSort; onSort: (sort: PlanSort) => void }) {
  const { dict } = useTranslation();
  const label = dict.my.plan.sort[sort];

  return (
    <Dropdown>
      <Dropdown.Trigger className="flex min-h-tap shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-foreground outline-none hover:bg-default data-[focus-visible=true]:ring-inset data-[focus-visible=true]:ring-offset-0">
        <ArrowUpDown aria-hidden className="size-4 text-muted" />
        <span className="sr-only">{dict.my.plan.sortPrefix}</span>
        <span>{label}</span>
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu
          aria-label={interpolate(dict.my.plan.sortLabel, { sort: label })}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[sort]}
          onAction={(key: Key) => {
            const next = PLAN_SORTS.find((option) => option === key);
            if (next) onSort(next);
          }}
        >
          {PLAN_SORTS.map((option) => (
            <Dropdown.Item key={option} id={option} textValue={dict.my.plan.sort[option]}>
              <Label>{dict.my.plan.sort[option]}</Label>
              <Dropdown.ItemIndicator />
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

function PlanStatus({ score, isSeen }: { score?: number; isSeen: boolean }) {
  const { dict } = useTranslation();
  if (!isSeen) return score === undefined ? null : <ScoreVerdict score={score} />;

  return (
    <span className="flex items-center gap-2">
      {score === undefined ? null : <ScoreVerdict score={score} />}
      <Chip size="sm" variant="soft" color="accent">
        <Repeat aria-hidden className="size-3" />
        <Chip.Label>{dict.my.plan.again}</Chip.Label>
      </Chip>
    </span>
  );
}

function PlanAction({
  row,
  isSeen,
  actions,
  href,
}: {
  row: PlanRow;
  isSeen: boolean;
  actions: LibraryActions;
  href: string;
}) {
  const { dict } = useTranslation();
  const { title, type } = row.title;

  if (type === 'movie') {
    const { rate, changeRating } = dict.saveToLibrary.toast;
    const { markMovie, markMovieAgain } = dict.my.actions;
    const rateLink = (
      <ForwardLink href={href} className="text-sm font-semibold text-accent no-underline">
        {row.rating === null ? rate : changeRating}
      </ForwardLink>
    );
    return (
      <RowCheckButton
        label={interpolate(isSeen ? markMovieAgain : markMovie, { title })}
        onCheck={() =>
          isSeen
            ? actions.watchMovieAgain(row, randomUuid(), rateLink)
            : actions.markMovieWatched(row, rateLink)
        }
      />
    );
  }

  const { start, startLabel, startOverLabel } = dict.my.plan;
  return (
    <RowTextButton
      label={interpolate(isSeen ? startOverLabel : startLabel, { title })}
      onPress={() => (isSeen ? actions.startOver(row, randomUuid()) : actions.start(row))}
    >
      {start}
    </RowTextButton>
  );
}

function PlanRowItem({
  row,
  actions,
  isEager,
}: {
  row: PlanRow;
  actions: LibraryActions;
  isEager: boolean;
}) {
  const { dict } = useTranslation();
  const { title } = row;
  const href = mediaRoute(title.type, title.slug);
  const isSeen = watchStatusOf(row, title.type) === 'watched';
  const newShowItems: RowMenuItem[] = [
    {
      id: 'start',
      label: dict.my.actions.startWatching,
      icon: ListPlus,
      onAction: () => actions.start(row),
    },
    {
      id: 'pick',
      label: dict.my.actions.watchedUntil,
      icon: CheckCheck,
      href: showPickRoute(title.slug),
    },
  ];
  const seenShowItems: RowMenuItem[] = [
    {
      id: 'start-over',
      label: dict.saveToLibrary.startOver,
      icon: Play,
      onAction: () => actions.startOver(row, randomUuid()),
    },
  ];
  const showItems = isSeen ? seenShowItems : newShowItems;
  const remove: RowMenuItem = {
    id: 'remove',
    label: dict.my.actions.removeFromPlan,
    swipeLabel: dict.my.actions.delete,
    icon: Trash2,
    onAction: () => actions.removeFromPlan(row),
  };

  return (
    <MediaRow
      href={href}
      title={title.title}
      note={alsoKnownAsNote(title, dict)}
      imageUrl={title.imageUrl}
      isEager={isEager}
      identity={mediaIdentity(title, dict)}
      status={<PlanStatus score={title.score} isSeen={isSeen} />}
      action={<PlanAction row={row} isSeen={isSeen} actions={actions} href={href} />}
      menu={{
        label: interpolate(dict.my.actions.more, { title: title.title }),
        items: [
          ...(title.type === 'show' ? showItems : []),
          { id: 'open', label: dict.my.actions.open, icon: ExternalLink, href },
        ],
        destructive: remove,
        swipe: [remove],
      }}
    />
  );
}

export function PlanList({ actions }: { actions: LibraryActions }) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const isMovedOut = useIsMovedOut();
  const [filter, setFilter] = useState<TypeFilter>('all');
  const [sort, setSort] = useState<PlanSort>('recent');
  const [query, setQuery] = useState('');
  const rowsRef = useRef<HTMLUListElement>(null);
  const term = useSearchTerm(query);
  const plan = usePlanList(term);
  const shownRows = (plan.data ?? []).filter((row) => !isMovedOut(row.title.mediaItemId, 'plan'));
  const rows =
    term === undefined
      ? orderPlan(shownRows, { sort, filter, now })
      : byRelevance(orderPlan(shownRows, { sort: 'recent', filter, now }), (row) => row.title);
  const resetKey = `${filter}:${sort}:${term ?? ''}`;
  const reveal = useRevealedRows(rows, resetKey);

  if (plan.isPending) return <LibraryListSkeleton list="plan" />;
  const failure = <ListFailure onRetry={() => void plan.refetch()} isRetrying={plan.isFetching} />;
  if (plan.isError && term === undefined) return failure;

  if (term === undefined && shownRows.length === 0 && !plan.isPlaceholderData) {
    return <EmptyList mascot="dream" {...dict.my.plan.empty} href={BROWSE_ROUTE} />;
  }

  const searchAllTypes = () => {
    setFilter('all');
    rowsRef.current?.focus();
  };
  const renderNoRows = () => {
    if (plan.isPlaceholderData) return <LateRows action="pill" />;
    return (
      <NoTitleMatches
        filter={shownRows.length > 0 ? filter : 'all'}
        term={term}
        filterCopy={dict.my.plan.filterEmpty}
        onSearchAll={searchAllTypes}
      />
    );
  };

  return (
    <Reveal className="flex flex-1 flex-col gap-3">
      <ListSearch
        label={dict.my.plan.searchLabel}
        placeholder={dict.my.plan.search}
        value={query}
        onChange={setQuery}
      />
      <FadingScrollRow activeKey={filter} contentKey={sort} activeSelector={SELECTED_FILTER}>
        <div className="flex w-max items-center gap-2 md:w-full md:justify-between">
          <SegmentedFilter
            label={dict.my.plan.filterLabel}
            options={TYPE_FILTERS.map((id) => ({ id, label: dict.my.plan.filter[id] }))}
            value={filter}
            onChange={setFilter}
            className="shrink-0 px-0"
          />
          {term === undefined ? <SortMenu sort={sort} onSort={setSort} /> : null}
        </div>
      </FadingScrollRow>
      {term === undefined ? null : (
        <MatchCount count={rows.length} isUpdating={plan.isPlaceholderData} />
      )}
      {plan.isError ? failure : null}
      {!plan.isError && rows.length === 0 ? renderNoRows() : null}
      <ul
        ref={rowsRef}
        tabIndex={-1}
        aria-label={dict.my.lists.plan}
        aria-busy={plan.isPlaceholderData}
        className={cn(
          'flex flex-col outline-none transition-opacity',
          plan.isPlaceholderData && 'opacity-60',
        )}
      >
        {reveal.shown.map((row, index) => (
          <li key={row.title.mediaItemId}>
            <PlanRowItem row={row} actions={actions} isEager={index < EAGER_ROWS} />
          </li>
        ))}
      </ul>
      <ShowMore
        key={resetKey}
        hasMore={reveal.hasMore}
        label={dict.my.loadMore}
        loadingLabel={dict.common.loading}
        rearmKey={reveal.shownCount}
        onMore={reveal.showMore}
      />
    </Reveal>
  );
}
