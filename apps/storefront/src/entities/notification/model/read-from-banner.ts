'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { notificationsApi } from '@/shared/api';
import { parseBannerHash } from '@/shared/config';
import { track } from '@/shared/lib';
import { NOTIFICATIONS_KEY } from './notification-keys';

const OPENED_FROM_BANNER = 'push';

function takeBannerIds(): string[] {
  const { hash, pathname, search } = window.location;
  const link = parseBannerHash(hash);
  if (!link) return [];
  window.history.replaceState(null, '', pathname + search + link.hash);
  return link.notificationIds;
}

export function useReadFromBanner(): void {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return;

    const markOpened = async () => {
      const ids = takeBannerIds();
      if (ids.length === 0) return;
      track('notification_open', { type: OPENED_FROM_BANNER });
      const results = await Promise.allSettled(ids.map((id) => notificationsApi.markAsRead(id)));
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          console.error('Marking a notification from a banner read failed', {
            id: ids[index],
            error: result.reason as unknown,
          });
        }
      });
      await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
    };
    const onHashChange = () => void markOpened();

    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isAuthenticated, queryClient]);
}
