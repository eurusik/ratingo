import { queryOptions } from '@tanstack/react-query';
import { pushApi } from '@/shared/api';

export const PUSH_CONFIG_KEY = ['push', 'config'] as const;

const CONFIG_STALE_MS = 60 * 60 * 1000;

export const pushConfigQuery = queryOptions({
  queryKey: PUSH_CONFIG_KEY,
  queryFn: () => pushApi.config(),
  staleTime: CONFIG_STALE_MS,
});
