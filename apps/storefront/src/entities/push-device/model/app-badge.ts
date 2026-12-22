'use client';

import { useEffect } from 'react';
import { usePushState } from './push-state';

function countOnIcon(count: number): void {
  if (!('setAppBadge' in navigator)) return;
  navigator.setAppBadge(count).catch(() => undefined);
}

export function useUnreadOnIcon(unreadCount: number | null): void {
  const { status } = usePushState();
  const shown = status === 'on' ? unreadCount : null;

  useEffect(() => {
    if (shown === null) return;
    countOnIcon(shown);
    return () => countOnIcon(0);
  }, [shown]);
}
