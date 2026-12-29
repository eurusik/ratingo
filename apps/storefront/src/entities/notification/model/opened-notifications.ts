'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NotificationItem } from '@/shared/api';
import { useForgetOnNewVisit } from '@/shared/lib';
import { pendingReadAll } from './pending-read-all';

function newestFirst(a: NotificationItem, b: NotificationItem): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export function unreadOrOpened(
  loaded: readonly NotificationItem[],
  opened: readonly NotificationItem[],
): NotificationItem[] {
  const openedIds = new Set(opened.map((item) => item.id));
  const shown = loaded.filter((item) => !item.isRead || openedIds.has(item.id));
  const shownIds = new Set(shown.map((item) => item.id));
  const goneFromServer = opened
    .filter((item) => !shownIds.has(item.id))
    .map((item) => ({ ...item, isRead: true }));
  return goneFromServer.length === 0 ? shown : [...shown, ...goneFromServer].sort(newestFirst);
}

export function useOpenedNotifications() {
  const [opened, setOpened] = useState<readonly NotificationItem[]>([]);
  const forget = useCallback(() => setOpened([]), []);
  useForgetOnNewVisit(forget);
  useEffect(
    () =>
      pendingReadAll.subscribe(() => {
        if (pendingReadAll.isPending()) forget();
      }),
    [forget],
  );

  const keep = useCallback(
    (item: NotificationItem) =>
      setOpened((kept) => [...kept.filter(({ id }) => id !== item.id), item]),
    [],
  );
  return { opened, keep, forget };
}
