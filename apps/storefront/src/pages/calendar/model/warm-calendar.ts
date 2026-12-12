'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { kyivDateKey } from './calendar-dates';
import { parseCalendarLocation, type CalendarMode } from './calendar-query';
import { rangeOptions } from './use-calendar-range';
import { weekQuery } from './use-calendar-week';

const GUEST_MODES: readonly CalendarMode[] = ['all'];
const VIEWER_MODES: readonly CalendarMode[] = ['mine', 'all'];

export function useWarmCalendar(isEnabled: boolean): void {
  const queryClient = useQueryClient();
  const { user, isLoading } = useAuth();
  const viewerId = user?.id ?? null;

  useEffect(() => {
    if (!isEnabled || isLoading) return;
    const { weekStart, type } = parseCalendarLocation({}, kyivDateKey(new Date()));
    const modes = viewerId === null ? GUEST_MODES : VIEWER_MODES;
    modes.forEach((mode) => {
      void queryClient.prefetchQuery(rangeOptions(viewerId, weekQuery(weekStart, mode, type)));
    });
  }, [isEnabled, isLoading, viewerId, queryClient]);
}
