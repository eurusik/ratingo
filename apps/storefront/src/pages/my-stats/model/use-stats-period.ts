'use client';

import { useSearchParams } from 'next/navigation';
import type { WatchPeriod } from '@/entities/library';
import { AT_PARAM, PERIOD_PARAM, parseStatsPeriod, statsHref } from './stats-period';

export function useStatsPeriod(): WatchPeriod {
  const params = useSearchParams();
  return parseStatsPeriod(params?.get(PERIOD_PARAM) ?? null, params?.get(AT_PARAM) ?? null);
}

export function showStatsPeriod(period: WatchPeriod): void {
  window.history.replaceState(null, '', statsHref(period));
}
