'use client';

import { queryOptions, useQuery } from '@tanstack/react-query';
import { catalogApi } from '@/shared/api';
import { toSeasons, type Season } from './season';

export interface ShowEpisodes {
  showId: string;
  seasons: Season[];
}

const SHOW_STALE_MS = 10 * 60 * 1000;

export function showEpisodesQuery(slug: string) {
  return queryOptions({
    queryKey: ['catalog', 'show-episodes', slug] as const,
    staleTime: SHOW_STALE_MS,
    queryFn: async (): Promise<ShowEpisodes> => {
      const show = await catalogApi.getShowBySlug(slug);
      return { showId: show.showId, seasons: toSeasons(show.seasons) };
    },
  });
}

export function useShowEpisodes(slug: string) {
  return useQuery(showEpisodesQuery(slug));
}
