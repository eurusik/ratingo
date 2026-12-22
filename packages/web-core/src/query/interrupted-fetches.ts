import type { Query, QueryClient, QueryFilters, QueryKey } from '@tanstack/react-query';

const interrupted = new WeakMap<Query, Query['state']['fetchMeta']>();

export async function interruptFetches(
  queryClient: QueryClient,
  filters: QueryFilters,
): Promise<void> {
  for (const query of queryClient.getQueryCache().findAll(filters)) {
    if (query.state.fetchStatus !== 'idle') interrupted.set(query, query.state.fetchMeta);
  }
  await queryClient.cancelQueries(filters);
}

export function markStaleAndResumeFetches(queryClient: QueryClient, queryKey: QueryKey): void {
  void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
  for (const query of queryClient.getQueryCache().findAll({ queryKey })) {
    const meta = interrupted.get(query);
    if (meta === undefined) continue;
    interrupted.delete(query);
    if (query.isActive()) {
      query.fetch(undefined, { meta: meta ?? undefined }).catch(() => undefined);
    }
  }
}
