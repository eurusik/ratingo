'use client';

import { useEffect } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { takePendingIntent } from '@/shared/auth';
import { usePersonFollows } from './person-follows';

export function useReplayFollowAfterSignIn(): void {
  const { isLoading, isAuthenticated } = useAuth();
  const { follow } = usePersonFollows();

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    const intent = takePendingIntent('follow');
    if (intent) follow({ tmdbId: intent.personTmdbId, name: intent.title });
  }, [isLoading, isAuthenticated, follow]);
}
