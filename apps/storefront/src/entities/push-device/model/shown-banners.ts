'use client';

import { useEffect } from 'react';
import type { ConfirmedUnread } from './app-badge';
import { usePushState } from './push-state';

export async function closeShownBanners(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const shown = (await registration?.getNotifications()) ?? [];
  shown.forEach((notification) => notification.close());
}

function closeSeenBanners(): void {
  closeShownBanners().catch((error: unknown) => {
    console.error('Closing the banners already seen in Ratingo failed', { error });
  });
}

interface SeenInRatingo {
  isCenterOpen: boolean;
  unread: ConfirmedUnread | null;
}

export function useCloseSeenBanners({ isCenterOpen, unread }: SeenInRatingo): void {
  const isOn = usePushState().status === 'on';
  const isListShown = isOn && isCenterOpen;
  const isAllRead = isOn && unread?.count === 0;
  const confirmedAt = unread?.confirmedAt;

  useEffect(() => {
    if (!isListShown) return;
    const closeWhenVisible = () => {
      if (document.visibilityState === 'visible') closeSeenBanners();
    };
    closeWhenVisible();
    document.addEventListener('visibilitychange', closeWhenVisible);
    return () => document.removeEventListener('visibilitychange', closeWhenVisible);
  }, [isListShown]);

  useEffect(() => {
    if (isAllRead) closeSeenBanners();
  }, [isAllRead, confirmedAt]);
}
