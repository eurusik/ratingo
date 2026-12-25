'use client';

import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useMediaState } from '@/entities/library';
import { catalogApi, type MediaType } from '@/shared/api';
import { toCommunity, type Community } from './community';

export interface CommunityTitle {
  mediaItemId: string;
  type: MediaType;
  slug: string;
}

const PAGE_MAY_MISS_CHANGE_MS = 24 * 60 * 60 * 1000;
const FRESH_MS = 60 * 1000;
const PAGE_AGE_UNKNOWN = 0;

function communityKey(mediaItemId: string) {
  return ['community', mediaItemId] as const;
}

async function fetchCommunity({ type, slug }: CommunityTitle): Promise<Community> {
  const details =
    type === 'movie' ? await catalogApi.getMovieBySlug(slug) : await catalogApi.getShowBySlug(slug);
  return toCommunity(details.stats);
}

function mayPageMissChange(changedAt: string | undefined): boolean {
  return changedAt !== undefined && Date.now() - Date.parse(changedAt) < PAGE_MAY_MISS_CHANGE_MS;
}

export function useCommunity(title: CommunityTitle, fromPage: Community): Community {
  const { mediaState, isResolving } = useMediaState(title.mediaItemId);
  const { data } = useQuery({
    queryKey: communityKey(title.mediaItemId),
    queryFn: () => fetchCommunity(title),
    initialData: fromPage,
    initialDataUpdatedAt: PAGE_AGE_UNKNOWN,
    enabled: !isResolving,
    staleTime: () => (mayPageMissChange(mediaState?.updatedAt) ? FRESH_MS : Infinity),
  });
  return data;
}

export function refreshCommunity(queryClient: QueryClient, mediaItemId: string): void {
  void queryClient.invalidateQueries({ queryKey: communityKey(mediaItemId) });
}
