'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { hasModerationNews, pendingWelcomeOf } from '@/entities/team-role';
import { moderationApi } from '@/shared/api';
import type { PendingContent } from './welcome-dialog-state';

const NEWS: PendingContent = { kind: 'news' };

function pendingContentOf(user: Parameters<typeof pendingWelcomeOf>[0]): PendingContent | null {
  const welcome = pendingWelcomeOf(user);
  if (welcome) return { kind: 'greeting', grantedBy: welcome.grantedBy };
  return hasModerationNews(user) ? NEWS : null;
}

export function usePendingWelcome() {
  const { user, refreshUser } = useAuth();
  const [seenBy, setSeenBy] = useState<string>();
  const pending = useMemo(() => pendingContentOf(user), [user]);
  if (seenBy !== undefined && user && !pending) setSeenBy(undefined);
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
    pending: seenBy === user?.id ? null : pending,
    markSeen: () => {
      setSeenBy(user?.id);
      saveSeen();
    },
  };
}
