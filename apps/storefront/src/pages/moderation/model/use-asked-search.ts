'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CHANGES_SEARCH_PARAM, MODERATION_ROUTE } from '@/shared/config';

export function useAskedSearch() {
  const inUrl = useSearchParams()?.get(CHANGES_SEARCH_PARAM) ?? '';
  const [seen, setSeen] = useState(inUrl);
  const [asked, setAsked] = useState({ search: inUrl, visit: 0 });

  if (inUrl !== seen) {
    setSeen(inUrl);
    if (inUrl) setAsked(({ visit }) => ({ search: inUrl, visit: visit + 1 }));
  }

  return {
    ...asked,
    forget: () => {
      if (inUrl) window.history.replaceState(null, '', MODERATION_ROUTE);
    },
  };
}
