'use client';

import { useCallback } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { discussionThread } from '@/entities/notification';
import type { NotificationItem } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import type { RowMenuItem } from '@/shared/ui';
import { useThreadMute } from './use-thread-mute';

export function useThreadMuteItem(): (item: NotificationItem) => RowMenuItem | null {
  const { dict } = useTranslation();
  const mute = useThreadMute();
  const copy = dict.notifications.thread;

  return useCallback(
    (item) => {
      const thread = discussionThread(item);
      const { mediaSummary } = item;
      if (!thread || !mediaSummary) return null;
      const { reviewId, threadMuted } = thread;
      return {
        id: 'mute',
        label: threadMuted ? copy.unmute : copy.mute,
        swipeLabel: threadMuted ? copy.unmuteShort : copy.muteShort,
        icon: threadMuted ? Bell : BellOff,
        onAction: () => mute({ reviewId, mediaItemId: mediaSummary.id }, !threadMuted),
      };
    },
    [copy, mute],
  );
}
