'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { reactorsKey } from '@/entities/review';
import { reviewsApi, type Reaction, type ReactionTarget } from '@/shared/api';

const REACTORS_STALE_MS = 60_000;

export function useReactors({ type, id }: ReactionTarget, reaction: Reaction | null) {
  const viewerId = useAuth().user?.id ?? null;
  const query = useInfiniteQuery({
    queryKey: [...reactorsKey({ type, id }), viewerId, reaction],
    queryFn: ({ pageParam }) =>
      reviewsApi.listReactors({ type, id }, { reaction, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: REACTORS_STALE_MS,
  });
  const pages = query.data?.pages ?? [];
  return {
    query,
    reactors: pages.flatMap((page) => page.data),
    hiddenCount: pages[0]?.hiddenCount ?? 0,
  };
}
