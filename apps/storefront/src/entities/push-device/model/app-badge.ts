'use client';

import { useEffect } from 'react';
import { usePushState } from './push-state';

export interface ConfirmedUnread {
  count: number;
  confirmedAt: number;
}

export function countOnIcon(count: number): void {
  if (!('setAppBadge' in navigator)) return;
  navigator.setAppBadge(count).catch(() => undefined);
}

export function useUnreadOnIcon(unread: ConfirmedUnread | null): void {
  const { status } = usePushState();
  const count = status === 'on' ? unread?.count : undefined;
  const confirmedAt = unread?.confirmedAt;
  const isShown = count !== undefined;

  useEffect(() => {
    if (count !== undefined) countOnIcon(count);
  }, [count, confirmedAt]);

  useEffect(() => {
    if (!isShown) return;
    return () => countOnIcon(0);
  }, [isShown]);
}
