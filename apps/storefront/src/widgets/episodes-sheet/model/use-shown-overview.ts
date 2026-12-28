'use client';

import { useEpisodeOverview, type Episode, type EpisodeOverviewState } from '@/entities/episode';
import { usePublishedText, type FixPlace } from '@/features/fix-text';

export function useShownOverview(
  showSlug: string,
  episode: Episode,
  place: FixPlace,
): EpisodeOverviewState {
  const state = useEpisodeOverview(showSlug, episode);
  const loaded = state.overview?.overview;
  const text = usePublishedText(place, 'episode.overview', loaded);
  if (state.isLoading || state.isFailed || text === loaded) return state;

  return {
    ...state,
    overview: text ? { number: episode.number, overview: text, isUkrainian: true } : undefined,
  };
}
