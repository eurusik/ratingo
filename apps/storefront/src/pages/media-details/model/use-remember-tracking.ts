'use client';

import { useEffect } from 'react';
import {
  nextUpcoming,
  rememberTrackingState,
  trackingStateOf,
  type Season,
  type ShowTracking,
} from '@/entities/episode';
import type { EpisodesTracker } from '@/widgets/episodes-sheet';
import type { ActionMedia } from './action-media';
import { useTitleStatus } from './use-title-status';

function useShowTracking(
  media: Pick<ActionMedia, 'mediaItemId' | 'type'>,
  { rewatch, summary }: EpisodesTracker,
): ShowTracking | undefined {
  const status = useTitleStatus(media);
  if (status === undefined) return undefined;
  if (rewatch) return 'rewatching';
  if (summary.watched === 0) return status === 'watched' ? 'start-watched' : 'start';
  return status === 'watched' ? 'watched' : 'watching';
}

export function useRememberTracking(
  media: Pick<ActionMedia, 'mediaItemId' | 'type' | 'slug'>,
  seasons: Season[],
  tracker: EpisodesTracker,
) {
  const { canTrack, isResolving, now } = tracker;
  const { slug } = media;
  const tracking = useShowTracking(media, tracker);
  const hasClock = Number.isFinite(now);
  const hasUpcoming = hasClock && nextUpcoming(seasons, now) !== undefined;

  useEffect(() => {
    if (isResolving || !canTrack || !hasClock || tracking === undefined) return;
    rememberTrackingState(slug, trackingStateOf(tracking, hasUpcoming));
  }, [slug, isResolving, canTrack, hasClock, tracking, hasUpcoming]);
}
