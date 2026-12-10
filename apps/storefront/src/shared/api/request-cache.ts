export interface CatalogCache {
  revalidateSeconds: number;
  timeoutMs?: number;
  retries?: number;
}

const CACHED_REQUEST_TIMEOUT_MS = 5000;
const CACHED_REQUEST_RETRIES = 1;

export const SKIP_BROWSER_CACHE = 'skip-browser-cache';

export type RequestCachePolicy = CatalogCache | typeof SKIP_BROWSER_CACHE;

export function cacheOptions(cache: RequestCachePolicy | undefined) {
  if (!cache) return {};
  if (cache === SKIP_BROWSER_CACHE) return { cache: 'no-cache' as const };
  return {
    next: { revalidate: cache.revalidateSeconds },
    timeout: cache.timeoutMs ?? CACHED_REQUEST_TIMEOUT_MS,
    retry: { limit: cache.retries ?? CACHED_REQUEST_RETRIES },
  };
}
