'use client';

import { useEffect } from 'react';
import { openDocumentLocation } from '@/shared/lib';
import { takeTappedBanner, TAPPED_BANNER_MESSAGE } from '@/shared/push';

const landedOn = typeof window === 'undefined' ? null : window.location.href;

async function openTappedBanner(alreadyOpen: string | null): Promise<void> {
  const url = await takeTappedBanner();
  if (url && url !== alreadyOpen) openDocumentLocation(url);
}

export function useOpenTappedBanner(): void {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('caches' in window)) return;
    const open = (alreadyOpen: string | null = null) => {
      openTappedBanner(alreadyOpen).catch((error: unknown) => {
        console.error('Opening the page of a tapped banner failed', { error });
      });
    };
    const openWhenVisible = () => {
      if (document.visibilityState === 'visible') open();
    };
    const openOnMessage = ({ data }: MessageEvent<unknown>) => {
      if (data === TAPPED_BANNER_MESSAGE) open();
    };

    open(landedOn);
    document.addEventListener('visibilitychange', openWhenVisible);
    navigator.serviceWorker.addEventListener('message', openOnMessage);
    return () => {
      document.removeEventListener('visibilitychange', openWhenVisible);
      navigator.serviceWorker.removeEventListener('message', openOnMessage);
    };
  }, []);
}
