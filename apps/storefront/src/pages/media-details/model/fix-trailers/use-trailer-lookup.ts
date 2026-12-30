'use client';

import { useQuery } from '@tanstack/react-query';
import { MODERATION_QUERY_KEY, moderationApi, type TrailerLookup } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { useDebouncedValue } from '@/shared/lib';
import { isLinkProblem, readTrailerProblem, type LinkProblem } from './publish-trailer';

const TYPING_PAUSE_MS = 400;

interface LookupResult {
  found?: TrailerLookup;
  problem?: LinkProblem;
}

export function useTrailerLookup(mediaItemId: string, link: string, isPublishing: boolean) {
  const asModerator = useModeratorRequest();
  const url = link.trim();
  const settledUrl = useDebouncedValue(url, TYPING_PAUSE_MS);
  const isReady = url !== '' && url === settledUrl;

  const lookUp = async (signal: AbortSignal): Promise<LookupResult> => {
    try {
      return {
        found: await asModerator(() => moderationApi.lookUpTrailer(mediaItemId, url, signal)),
      };
    } catch (error) {
      const problem = await readTrailerProblem(error);
      if (problem && isLinkProblem(problem)) return { problem };
      throw error;
    }
  };
  const { data, isError, isFetching, isPending, refetch } = useQuery({
    queryKey: [...MODERATION_QUERY_KEY, 'trailer-lookup', mediaItemId, url],
    queryFn: ({ signal }) => lookUp(signal),
    enabled: isReady && !isPublishing,
    networkMode: 'always',
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  return {
    found: isReady ? data?.found : undefined,
    problem: isReady ? data?.problem : undefined,
    hasFailed: isReady && isError && !isFetching,
    isChecking: url !== '' && (!isReady || (isPending && !isError) || (isError && isFetching)),
    checkAgain: () => void refetch(),
  };
}
