'use client';

import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reviewRepliesKey } from '@/entities/review';
import { parseReviewThreadHash } from '@/shared/config';
import { onNavigationTransitionEnd } from '@/shared/lib';
import type { ThreadFocus } from './thread-focus';

function dropThreadHash(): void {
  const { hash, pathname, search } = window.location;
  if (parseReviewThreadHash(hash)) window.history.replaceState(null, '', pathname + search);
}

export function useThreadFocus() {
  const queryClient = useQueryClient();
  const [focus, setFocus] = useState<ThreadFocus | null>(null);
  const [linkedReviewId, setLinkedReviewId] = useState<string | null>(null);

  const focusThread = useCallback((next: ThreadFocus) => {
    setLinkedReviewId(next.reviewId);
    setFocus(next);
  }, []);

  useEffect(() => {
    let cancelArrival = () => {};
    const openFrom = (hash: string) => {
      const link = parseReviewThreadHash(hash);
      if (!link) return;
      setLinkedReviewId(link.reviewId);
      cancelArrival();
      cancelArrival = onNavigationTransitionEnd(() => setFocus({ ...link, target: null }));
      void queryClient.invalidateQueries(
        { queryKey: reviewRepliesKey(link.reviewId) },
        { cancelRefetch: false },
      );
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
      cancelArrival();
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('click', onClick);
    };
  }, [queryClient]);

  const forgetFocus = useCallback(() => {
    setFocus(null);
    dropThreadHash();
  }, []);

  return { focus, linkedReviewId, focusThread, forgetFocus };
}
