'use client';

import { useEffect, useState } from 'react';
import { parseReviewThreadHash } from '@/shared/config';
import type { ThreadFocus } from './thread-focus';

export function useThreadFocus() {
  const [focus, setFocus] = useState<ThreadFocus | null>(null);

  useEffect(() => {
    const openFrom = (hash: string) => {
      const link = parseReviewThreadHash(hash);
      if (link) setFocus({ ...link, target: null });
    };
    const onHashChange = () => openFrom(window.location.hash);
    const onClick = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const { target } = event;
      const { origin, pathname } = window.location;
      const link = target instanceof Element ? target.closest('a') : null;
      if (link?.origin === origin && link.pathname === pathname) openFrom(link.hash);
    };

    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('click', onClick);
    };
  }, []);

  return [focus, setFocus] as const;
}
