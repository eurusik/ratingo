'use client';

import { useState } from 'react';
import { Button, Skeleton, buttonVariants } from '@heroui/react';
import { ChevronLeft, Settings } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import {
  NotificationRowsSkeleton,
  groupByAge,
  unreadOrOpened,
  useMarkNotificationRead,
  useNotificationCenter,
  useNotificationPages,
  useOpenedNotifications,
  useReadAllNotifications,
  useRefreshBesidesPages,
  useUnreadNotificationCount,
  type NotificationFilter,
} from '@/entities/notification';
import { PushOfferCard } from '@/features/turn-on-push';
import type { NotificationItem } from '@/shared/api';
import { LibraryShell } from '@/widgets/library-nav';
import { MY_ROUTE, NOTIFICATION_SETTINGS_ROUTE } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useClientNow, usePendingWhileMoving } from '@/shared/lib';
import {
  BackLink,
  EmptyPage,
  ForwardLink,
  PageHeader,
  SwitchedReveal,
  SECTION_TITLE_DESKTOP,
  SectionError,
  SegmentedFilter,
  ShowMore,
  SPLIT_SHELL_HEADER,
  STICKY_TOOLBAR,
} from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import { NotificationListRow } from './notification-list-row';

const SKELETON_ROWS = 8;

function FiltersSkeleton() {
  return (
    <div className={cn(STICKY_TOOLBAR, 'flex items-center gap-2')}>
      <Skeleton className="h-11 w-36 shrink-0 rounded-full" />
      <Skeleton className="h-11 w-14 shrink-0 rounded-full" />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-5 w-24 rounded-md" />
      <NotificationRowsSkeleton rows={SKELETON_ROWS} />
    </div>
  );
}

function NoNotifications({ filter }: { filter: NotificationFilter }) {
  const { dict } = useTranslation();
  const { allCaughtUp, empty } = dict.notifications;

  return (
    <SwitchedReveal className="flex flex-1 flex-col">
      <EmptyPage
        mascot="plane"
        title={filter === 'unread' ? allCaughtUp.title : empty}
        text={allCaughtUp.text}
      />
    </SwitchedReveal>
  );
}

type NotificationPages = ReturnType<typeof useNotificationPages>;

interface NotificationListProps {
  filter: NotificationFilter;
  pages: NotificationPages;
  opened: readonly NotificationItem[];
  onOpen: (item: NotificationItem) => void;
}

function NotificationList({ filter, pages, opened, onOpen }: NotificationListProps) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const markRead = useMarkNotificationRead();
  const isPending = usePendingWhileMoving(pages.isPending);

  if (pages.isPending || isPending) return <ListSkeleton />;
  if (pages.isError) {
    return (
      <SwitchedReveal className="py-4">
        <SectionError
          title={dict.notifications.failedTitle}
          onRetry={() => void pages.refetch()}
          isRetrying={pages.isFetching}
          className="min-h-80"
        />
      </SwitchedReveal>
    );
  }

  const loaded = pages.data.pages.flatMap((page) => page.data);
  const items = filter === 'all' ? loaded : unreadOrOpened(loaded, opened);
  if (items.length === 0 && !pages.hasNextPage) {
    return <NoNotifications filter={filter} />;
  }

  return (
    <SwitchedReveal className="flex flex-col gap-3">
      {groupByAge(items, now).map(({ group, items: groupItems }) => (
        <section key={group} aria-labelledby={`notifications-${group}`}>
          <h2 id={`notifications-${group}`} className="mb-1.5 text-sm font-bold text-muted">
            {dict.notifications.groups[group]}
          </h2>
          <ul className="flex flex-col">
            {groupItems.map((item) => (
              <li key={item.id}>
                <NotificationListRow
                  item={item}
                  now={now}
                  onOpen={(openedItem) => {
                    onOpen(openedItem);
                    return markRead(openedItem);
                  }}
                  onRead={markRead}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <ShowMore
        hasMore={pages.hasNextPage}
        isLoading={pages.isFetchingNextPage}
        label={dict.notifications.loadMore}
        loadingLabel={dict.common.loading}
        rearmKey={pages.data.pages.length}
        onMore={() => void pages.fetchNextPage({ cancelRefetch: false })}
      />
    </SwitchedReveal>
  );
}

function ReadAllButton({ className, onReadAll }: { className: string; onReadAll: () => void }) {
  const { dict } = useTranslation();

  return (
    <Button
      variant="ghost"
      className={cn('min-h-tap px-1 text-accent md:px-3', className)}
      onPress={onReadAll}
    >
      {dict.notifications.markAllRead}
    </Button>
  );
}

function NotificationsHeader() {
  const { dict } = useTranslation();
  const { user } = useAuth();
  const unreadCount = useUnreadNotificationCount();
  const readAll = useReadAllNotifications();

  return (
    <PageHeader
      title={dict.notifications.title}
      titleClassName={SECTION_TITLE_DESKTOP}
      className={SPLIT_SHELL_HEADER}
      leading={
        <BackLink
          fallbackHref={MY_ROUTE}
          aria-label={dict.notifications.back}
          className="-ms-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground md:hidden"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
      actions={
        <>
          {user && unreadCount > 0 ? (
            <ReadAllButton className="hidden md:inline-flex" onReadAll={readAll} />
          ) : null}
          {user ? (
            <ForwardLink
              href={NOTIFICATION_SETTINGS_ROUTE}
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'hidden rounded-full no-underline md:inline-flex',
              )}
            >
              {dict.notifications.settingsShort}
            </ForwardLink>
          ) : null}
        </>
      }
    />
  );
}

function Notifications() {
  const { dict } = useTranslation();
  const [filter, setFilter] = useState<NotificationFilter>('unread');
  const unreadCount = useUnreadNotificationCount();
  const readAll = useReadAllNotifications();
  const pages = useNotificationPages(filter);
  const refreshBesidesPages = useRefreshBesidesPages(filter);
  const { opened, keep, forget } = useOpenedNotifications();
  useNotificationCenter(pages.isError ? undefined : pages.data?.pages[0]);

  return (
    <>
      <PushOfferCard />
      <div className={cn(STICKY_TOOLBAR, 'flex items-center gap-2')}>
        <SegmentedFilter
          label={dict.notifications.filterLabel}
          options={[
            {
              id: 'unread',
              label:
                unreadCount > 0
                  ? interpolate(dict.notifications.unreadFilter, { count: unreadCount })
                  : dict.notifications.filter.unread,
            },
            { id: 'all', label: dict.notifications.filter.all },
          ]}
          value={filter}
          onChange={(next) => {
            forget();
            setFilter(next);
          }}
          isProminent
          className="px-0"
        />
        <span className="flex-1" />
        {unreadCount > 0 ? <ReadAllButton className="md:hidden" onReadAll={readAll} /> : null}
      </div>
      <PullToRefresh
        fillsHeight
        onRefresh={() => pages.refetch().finally(forget).then(refreshBesidesPages)}
      >
        <NotificationList filter={filter} pages={pages} opened={opened} onOpen={keep} />
      </PullToRefresh>
      <p className="pt-3 text-center text-[13px] text-muted md:text-start">
        {dict.notifications.footnote}
      </p>
      <ForwardLink
        href={NOTIFICATION_SETTINGS_ROUTE}
        className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface text-sm font-semibold text-foreground/85 no-underline outline-none focus-visible:outline-2 focus-visible:outline-focus md:hidden"
      >
        <Settings aria-hidden className="size-4" />
        {dict.notifications.settings}
      </ForwardLink>
    </>
  );
}

function NotificationsSkeleton() {
  return (
    <>
      <PushOfferCard />
      <FiltersSkeleton />
      <ListSkeleton />
    </>
  );
}

export function NotificationsView() {
  return (
    <LibraryShell
      current="notifications"
      header={<NotificationsHeader />}
      skeleton={<NotificationsSkeleton />}
    >
      <Notifications />
    </LibraryShell>
  );
}

export function NotificationsViewSkeleton() {
  return (
    <LibraryShell
      current="notifications"
      header={<NotificationsHeader />}
      skeleton={<NotificationsSkeleton />}
    >
      <NotificationsSkeleton />
    </LibraryShell>
  );
}
