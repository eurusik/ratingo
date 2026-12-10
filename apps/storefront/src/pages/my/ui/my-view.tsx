'use client';

import { useState } from 'react';
import { Skeleton } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import {
  isEmptyLibrary,
  useLibraryCounts,
  type MainLibraryList,
  type MainTitleList,
} from '@/entities/library';
import { useFollowedPeopleCount } from '@/entities/person';
import { LibraryShell, useMainListCount } from '@/widgets/library-nav';
import { NotificationBell, ProfileMenu } from '@/widgets/header';
import type { LibraryCounts } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { PageHeader, SECTION_TITLE_DESKTOP, STICKY_TOOLBAR } from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import { useLibraryActions, type LibraryActions } from '../model/library-actions';
import { LibraryMovesProvider } from '../model/library-moves';
import type { MyRoute } from '../model/my-route';
import { useRefreshPeople } from '../model/people-queries';
import { HistoryList } from './history-list';
import { ListChips } from './list-chips';
import { ChipsSkeleton, LibraryListSkeleton } from './list-states';
import { NewUserStart } from './new-user-start';
import { PeopleList } from './people-list';
import { PlanList } from './plan-list';
import { WatchingList } from './watching-list';

function useStartsEmpty(
  counts: LibraryCounts | undefined,
  peopleCount: number | undefined,
): boolean | undefined {
  const [startsEmpty, setStartsEmpty] = useState<boolean>();
  if (counts && peopleCount !== undefined && startsEmpty === undefined)
    setStartsEmpty(isEmptyLibrary(counts) && peopleCount === 0);
  return startsEmpty;
}

const PHONE_ACTIONS = 'flex items-center gap-1 md:hidden';

const PHONE_ACTIONS_PLACEHOLDER = (
  <div aria-hidden className={PHONE_ACTIONS}>
    <Skeleton className="size-11 rounded-full" />
    <Skeleton className="size-11 rounded-full" />
  </div>
);

function PhoneHeaderActions() {
  const { user, isLoading } = useAuth();

  if (isLoading) return PHONE_ACTIONS_PLACEHOLDER;
  if (!user) return null;
  return (
    <div className={PHONE_ACTIONS}>
      <NotificationBell />
      <ProfileMenu user={user} />
    </div>
  );
}

function PhoneHeader() {
  const { dict } = useTranslation();

  return <PageHeader title={dict.nav.my} className="md:sr-only" actions={<PhoneHeaderActions />} />;
}

function SelectedList({ list, watchingFilter, actions }: MyRoute & { actions: LibraryActions }) {
  if (list === 'people') return <PeopleList />;
  if (list === 'plan') return <PlanList actions={actions} />;
  if (list === 'history') return <HistoryList actions={actions} />;
  return <WatchingList key={watchingFilter} actions={actions} initialFilter={watchingFilter} />;
}

type PluralForms = Dictionary['my']['titleCount'];

const COUNT_FORMS: Record<MainTitleList, (dict: Dictionary) => PluralForms> = {
  watching: (dict) => dict.my.watching.showCount,
  plan: (dict) => dict.my.titleCount,
  history: (dict) => dict.my.history.summary,
};

function countLabel(list: MainLibraryList, count: number, dict: Dictionary, locale: Locale) {
  if (list === 'people') return String(count);
  return interpolate(pluralize(count, COUNT_FORMS[list](dict), locale), { count });
}

function ListHeader({ list }: { list: MainLibraryList }) {
  const { dict, locale } = useTranslation();
  const count = useMainListCount()(list);

  return (
    <div className="max-md:sr-only md:sticky md:top-16 md:z-20 md:flex md:min-h-11 md:items-center md:pb-4 md:box-content md:gap-3 md:border-b md:border-separator md:bg-background">
      <h2 className={cn('font-extrabold', SECTION_TITLE_DESKTOP)}>{dict.my.lists[list]}</h2>
      {count === undefined ? null : (
        <>
          <span aria-hidden className="h-6 w-px bg-separator" />
          <span className="text-sm text-muted tabular-nums">
            {countLabel(list, count, dict, locale)}
          </span>
        </>
      )}
    </div>
  );
}

function Library({ list, watchingFilter }: MyRoute) {
  const actions = useLibraryActions();
  const refreshPeople = useRefreshPeople();
  const startsEmpty = useStartsEmpty(useLibraryCounts(), useFollowedPeopleCount());

  if (startsEmpty && list !== 'people') return <NewUserStart actions={actions} />;

  const refresh = async () => {
    await Promise.all([actions.refresh(), refreshPeople()]);
  };

  return (
    <PullToRefresh fillsHeight onRefresh={refresh}>
      <div className="flex flex-1 flex-col gap-3">
        <div className={cn(STICKY_TOOLBAR, 'md:hidden')}>
          <ListChips current={list} />
        </div>
        <ListHeader list={list} />
        <SelectedList list={list} watchingFilter={watchingFilter} actions={actions} />
      </div>
    </PullToRefresh>
  );
}

function LibrarySkeleton({ list }: { list: MainLibraryList }) {
  return (
    <div className="flex flex-col gap-3">
      <ChipsSkeleton />
      <ListHeader list={list} />
      <LibraryListSkeleton list={list} />
    </div>
  );
}

export function MyViewSkeleton({ list }: { list: MainLibraryList }) {
  const skeleton = <LibrarySkeleton list={list} />;
  return (
    <LibraryShell current={list} header={<PhoneHeader />} skeleton={skeleton}>
      {skeleton}
    </LibraryShell>
  );
}

export function MyView({ list, watchingFilter }: MyRoute) {
  return (
    <LibraryShell
      current={list}
      header={<PhoneHeader />}
      skeleton={<LibrarySkeleton list={list} />}
    >
      <LibraryMovesProvider>
        <Library list={list} watchingFilter={watchingFilter} />
      </LibraryMovesProvider>
    </LibraryShell>
  );
}
