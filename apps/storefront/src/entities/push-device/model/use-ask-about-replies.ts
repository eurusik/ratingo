'use client';

import { useCallback } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { askAboutPush } from './push-ask';
import { canAskAboutPush } from './push-silence';

export function useAskAboutReplies(): (done: string) => boolean {
  const { user } = useAuth();

  return useCallback(
    (done) => {
      if (!user || !canAskAboutPush()) return false;
      return user.profile.privacy.notifyDiscussions && askAboutPush('reply', done);
    },
    [user],
  );
}
