'use client';

import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import {
  MODERATION_QUERY_KEY,
  moderationApi,
  type Revision,
  type RevisionDetails,
  type RevisionFilter,
  type RevisionPage,
} from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';

const REVISIONS_KEY = [...MODERATION_QUERY_KEY, 'revisions'] as const;

interface RevisionList {
  filter: RevisionFilter;
  mediaItemId?: string;
  search?: string;
}

export type RevisionPages = ReturnType<typeof useRevisionPages>;

export function useRevisionPages(list: RevisionList) {
  const asModerator = useModeratorRequest();
  return useInfiniteQuery({
    queryKey: [...REVISIONS_KEY, list],
    queryFn: ({ pageParam, signal }) =>
      asModerator(() => moderationApi.listRevisions({ ...list, cursor: pageParam }, signal)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: (previous) => previous,
  });
}

function listedRevision(queryClient: QueryClient, revisionId: string): Revision | undefined {
  return queryClient
    .getQueriesData<InfiniteData<RevisionPage>>({ queryKey: REVISIONS_KEY })
    .flatMap(([, list]) => list?.pages ?? [])
    .flatMap((page) => page.data)
    .find(({ id }) => id === revisionId);
}

async function readRevision(
  revisionId: string,
  signal: AbortSignal,
): Promise<RevisionDetails | null> {
  try {
    return await moderationApi.getRevision(revisionId, signal);
  } catch (error) {
    const code = await getApiErrorCode(error);
    if (code === ErrorCode.RESOURCE_NOT_FOUND || code === ErrorCode.VALIDATION_ERROR) return null;
    throw error;
  }
}

export function useRevision(revisionId: string) {
  const queryClient = useQueryClient();
  const asModerator = useModeratorRequest();
  const query = useQuery({
    queryKey: [...MODERATION_QUERY_KEY, 'revision', revisionId],
    queryFn: ({ signal }) => asModerator(() => readRevision(revisionId, signal)),
  });
  const details = query.data ?? undefined;

  return {
    query,
    details,
    revision: details ?? (query.isPending ? listedRevision(queryClient, revisionId) : undefined),
  };
}
