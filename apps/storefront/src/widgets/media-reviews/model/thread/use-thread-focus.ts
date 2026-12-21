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
    const onClick = ({ target }: MouseEvent) => {
      const link = target instanceof Element ? target.closest('a') : null;
      if (link?.pathname === window.location.pathname) openFrom(link.hash);
    };

    openFrom(window.location.hash);
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return [focus, setFocus] as const;
}
