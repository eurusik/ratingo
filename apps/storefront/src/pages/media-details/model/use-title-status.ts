'use client';

import {
  useMediaState,
  useWatchStatus,
  viewerMarkOf,
  watchStatusOf,
  type WatchStatus,
} from '@/entities/library';
import type { ActionMedia } from './action-media';

export function useTitleStatus(
  media: Pick<ActionMedia, 'mediaItemId' | 'type'>,
): WatchStatus | undefined {
  const statusOnCards = useWatchStatus(media);
  const { mediaState, isResolving } = useMediaState(media.mediaItemId);
  if (!isResolving) return watchStatusOf(viewerMarkOf(mediaState), media.type);
  return statusOnCards === 'none' ? undefined : statusOnCards;
}
