'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { MY_PEOPLE_KEY } from './followed-people-keys';

export function useForgetPeopleOnUserChange(): void {
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;
  const previousUserId = useRef(userId);

  useEffect(() => {
    const previous = previousUserId.current;
    previousUserId.current = userId;
    if (previous !== null && previous !== userId)
      queryClient.removeQueries({ queryKey: MY_PEOPLE_KEY });
  }, [queryClient, userId]);
}
