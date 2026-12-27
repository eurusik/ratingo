'use client';

import {
  useMediaState,
  useWatchStatus,
  viewerMarkOf,
  watchStatusOf,
  type WatchStatus,
} from '@/entities/library';
import type { ActionMedia } from './action-media';

export function useTitleStatus(media: Pick<ActionMedia, 'mediaItemId' | 'type'>): WatchStatus {
  const statusOnCards = useWatchStatus(media);
  const { mediaState, isResolving } = useMediaState(media.mediaItemId);
  return isResolving ? statusOnCards : watchStatusOf(viewerMarkOf(mediaState), media.type);
}
