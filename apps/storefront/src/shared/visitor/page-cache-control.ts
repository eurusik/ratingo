import { EDGE_CACHED_PAGE_CACHE_CONTROL, UNCACHED_PAGE_CACHE_CONTROL } from './constants';
import { classifyVisitor, servesStoredPageOnly } from './visitor-kind';

interface DocumentRequest {
  userAgent: string | null;
  hasLocaleCookie: boolean;
}

export function documentCacheControl({ userAgent, hasLocaleCookie }: DocumentRequest): string {
  if (hasLocaleCookie || servesStoredPageOnly(classifyVisitor(userAgent))) {
    return UNCACHED_PAGE_CACHE_CONTROL;
  }
  return EDGE_CACHED_PAGE_CACHE_CONTROL;
}
