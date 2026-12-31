'use client';

import { useEffect, useRef, useState } from 'react';
import { useIsRefreshArriving } from './page-refresh';

const SEEN_AFTER_MS = 4000;

export function useFreshValue<T extends HTMLElement>(value: string) {
  const isArriving = useIsRefreshArriving();
  const [known, setKnown] = useState({ value, isFresh: isArriving });
  const ref = useRef<T>(null);
  if (known.value !== value) setKnown({ value, isFresh: isArriving });
  const { isFresh } = known;

  useEffect(() => {
    const element = ref.current;
    if (!isFresh || !element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (!entry?.isIntersecting) return;
      timer = setTimeout(
        () => setKnown((latest) => ({ ...latest, isFresh: false })),
        SEEN_AFTER_MS,
      );
    });
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [isFresh, value]);

  return { ref, isFresh };
}
