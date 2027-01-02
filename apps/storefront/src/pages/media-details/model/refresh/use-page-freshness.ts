'use client';

import { useEffect } from 'react';
import {
  publishedStillsOf,
  publishedValueOf,
  usePublishedValues,
  type PublishedValue,
} from '@/entities/fix';
import type { DetailFixField } from '@/shared/api';
import type { PageFacts } from './page-facts';

const alreadyShown = new WeakSet<PublishedValue>();

export function usePageFreshness(
  mediaItemId: string,
  facts: PageFacts,
  refresh: () => unknown,
): void {
  const published = usePublishedValues();

  useEffect(() => {
    const outdatedFacts = (Object.keys(facts) as DetailFixField[]).flatMap((field) => {
      const entry = publishedValueOf(published, { mediaItemId }, field);
      return entry?.replaced.has(facts[field] ?? null) ? [entry] : [];
    });
    const unseen = [...outdatedFacts, ...publishedStillsOf(published, mediaItemId)].filter(
      (entry) => !alreadyShown.has(entry),
    );
    if (unseen.length === 0) return;
    unseen.forEach((entry) => alreadyShown.add(entry));
    refresh();
  }, [facts, mediaItemId, published, refresh]);
}
