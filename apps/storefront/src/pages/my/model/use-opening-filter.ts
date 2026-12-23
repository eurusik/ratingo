'use client';

import { useState } from 'react';
import { firstFilledFilter, type WatchingFilter } from './watching-filters';

export function useOpeningFilter(counts: Record<WatchingFilter, number>): WatchingFilter {
  const [hasShownEpisodes, setHasShownEpisodes] = useState(false);
  if (counts.episodes > 0 && !hasShownEpisodes) setHasShownEpisodes(true);
  const hasCaughtUp = hasShownEpisodes && counts.waiting > 0;
  return hasCaughtUp ? 'episodes' : firstFilledFilter(counts);
}
