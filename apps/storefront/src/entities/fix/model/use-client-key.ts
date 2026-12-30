'use client';

import { useCallback, useRef } from 'react';
import { randomUuid } from '@/shared/lib';

export function useClientKey(): (request: object) => string {
  const last = useRef<{ payload: string; key: string }>(undefined);

  return useCallback((request) => {
    const payload = JSON.stringify(request);
    if (last.current?.payload !== payload) last.current = { payload, key: randomUuid() };
    return last.current.key;
  }, []);
}
