'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { pendingWelcomeOf } from '@/entities/team-role';
import { moderationApi } from '@/shared/api';

export function usePendingWelcome() {
  const { user, refreshUser } = useAuth();
  const [seenBy, setSeenBy] = useState<string>();
  const welcome = pendingWelcomeOf(user);
  if (seenBy !== undefined && user && !welcome) setSeenBy(undefined);
  const { mutate: saveSeen } = useMutation({
    mutationFn: () => moderationApi.markWelcomeSeen(),
    networkMode: 'always',
    onError: (error) =>
      console.warn('Could not save that the moderator welcome was seen, it will show again', {
        error,
      }),
    onSettled: refreshUser,
  });

  return {
    welcome: seenBy === user?.id ? null : welcome,
    markSeen: () => {
      setSeenBy(user?.id);
      saveSeen();
    },
  };
}
