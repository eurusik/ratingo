'use client';

import { useEffect } from 'react';
import { usePushState } from './push-state';

export async function closeShownBanners(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const shown = (await registration?.getNotifications()) ?? [];
  shown.forEach((notification) => notification.close());
}

export function useCloseShownBanners(): void {
  const isOn = usePushState().status === 'on';

  useEffect(() => {
    if (!isOn) return;
    const closeWhenVisible = () => {
      if (document.visibilityState !== 'visible') return;
      closeShownBanners().catch(() => undefined);
    };
    closeWhenVisible();
    document.addEventListener('visibilitychange', closeWhenVisible);
    return () => document.removeEventListener('visibilitychange', closeWhenVisible);
  }, [isOn]);
}
