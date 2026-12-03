'use client';

import { useEffect, useState } from 'react';

const LONG_PAGE_SCREENS = 2;

function isPageLong(): boolean {
  return document.documentElement.scrollHeight > window.innerHeight * LONG_PAGE_SCREENS;
}

export function useIsLongPage(): boolean {
  const [isLong, setIsLong] = useState(false);

  useEffect(() => {
    const update = () => setIsLong(isPageLong());
    update();
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  return isLong;
}
