import { NextResponse, type NextRequest } from 'next/server';
import { IS_PRODUCTION_SITE } from '@/shared/config';
import { LOCALE_COOKIE } from '@/shared/i18n';
import { CACHE_CONTROL_HEADER, USER_AGENT_HEADER, documentCacheControl } from '@/shared/visitor';

export function proxy(request: NextRequest): NextResponse {
  const response = NextResponse.next();
  if (IS_PRODUCTION_SITE) {
    const cacheControl = documentCacheControl({
      userAgent: request.headers.get(USER_AGENT_HEADER),
      hasLocaleCookie: request.cookies.has(LOCALE_COOKIE),
    });
    response.headers.set(CACHE_CONTROL_HEADER, cacheControl);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/people/:person',
      missing: [
        { type: 'header', key: 'rsc' },
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'next-router-segment-prefetch' },
        { type: 'header', key: 'next-router-state-tree' },
      ],
    },
  ],
};
