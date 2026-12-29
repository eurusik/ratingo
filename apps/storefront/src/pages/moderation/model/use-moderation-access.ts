'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { useCloseOnHide } from '@/shared/lib';

export type ModerationAccess = 'checking' | 'granted' | 'refused' | 'guest';

export function useModerationAccess(): ModerationAccess {
  const { isLoading, isAuthenticated, canModerate, refreshUser } = useAuth();
  const [hasAskedAgain, setHasAskedAgain] = useState(false);
  useCloseOnHide(setHasAskedAgain);
  const mayBeStale = !isLoading && isAuthenticated && !canModerate && !hasAskedAgain;

  useEffect(() => {
    if (!mayBeStale) return;
    let isCurrent = true;
    void refreshUser().then(() => {
      if (isCurrent) setHasAskedAgain(true);
    });
    return () => {
      isCurrent = false;
    };
  }, [mayBeStale, refreshUser]);

  if (canModerate) return 'granted';
  if (isLoading || mayBeStale) return 'checking';
  return isAuthenticated ? 'refused' : 'guest';
}
