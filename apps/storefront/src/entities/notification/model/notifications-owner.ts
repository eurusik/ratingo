'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { NOTIFICATIONS_KEY } from './notification-keys';

export function useForgetNotificationsOnUserChange(): void {
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;
  const previousUserId = useRef(userId);

  useEffect(() => {
    const previous = previousUserId.current;
    previousUserId.current = userId;
    if (previous !== null && previous !== userId)
      queryClient.removeQueries({ queryKey: NOTIFICATIONS_KEY });
  }, [queryClient, userId]);
}
