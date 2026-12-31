'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { moderationApi, type FixContext } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { randomUuid } from '@/shared/lib';
import type { FixPlace } from './fix-target';
import { fixContextKey } from './refresh-site';

export function useFixContext(place: FixPlace) {
  const asModerator = useModeratorRequest();
  const [formId] = useState(randomUuid);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: fixContextKey(formId),
    queryFn: ({ signal }) => asModerator(() => moderationApi.getFixContext(place, signal)),
    staleTime: Infinity,
  });
  const readAgain = useCallback(async (): Promise<FixContext> => {
    const { data: current } = await refetch({ throwOnError: true });
    if (!current) throw new Error('The fix context came back empty');
    return current;
  }, [refetch]);

  return { data, isError, isFetching, refetch, readAgain };
}

export type SiteContext = ReturnType<typeof useFixContext>;
