'use client';

import { useEffect, useRef } from 'react';
import { track, type AnalyticsEvents } from '@/shared/lib';
import type { ProgressNext, ProgressSlot, ProgressSummary } from './use-person-progress';

type RatioBucket = AnalyticsEvents['person_progress_view']['ratio_bucket'];

const QUARTER = 25;
const HALF = 50;
const WHOLE = 100;

export function ratioBucketOf(seen: number, total: number): RatioBucket {
  const percent = total > 0 ? Math.floor((seen / total) * WHOLE) : 0;
  if (seen === 0) return '0';
  if (seen >= total) return '100';
  if (percent <= QUARTER) return '1-25';
  return percent <= HALF ? '26-50' : '51-99';
}

function trackProgressView(summary: ProgressSummary): void {
  track('person_progress_view', {
    main_group: summary.main.group,
    state: summary.state,
    ratio_bucket: ratioBucketOf(summary.main.seen, summary.main.total),
  });
}

export function useTrackProgressView(tmdbId: number, slot: ProgressSlot): void {
  const trackedFor = useRef<number | null>(null);
  const summary = slot.kind === 'ready' ? slot.summary : null;

  useEffect(() => {
    if (!summary || trackedFor.current === tmdbId) return;
    trackedFor.current = tmdbId;
    trackProgressView(summary);
  }, [tmdbId, summary]);
}

export function trackProgressOpen(next: ProgressNext): void {
  track('open_title', {
    origin: 'person_progress',
    media_type: next.type,
    in_catalog: true,
    slot: next.slot,
  });
}
