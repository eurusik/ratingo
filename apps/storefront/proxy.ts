import { NextResponse, type NextRequest } from 'next/server';
import { renamedTitlePath } from '@/app/title-redirects';
import { IS_PRODUCTION_SITE, isPersonPath } from '@/shared/config';
import { LOCALE_COOKIE } from '@/shared/i18n';
import { CACHE_CONTROL_HEADER, USER_AGENT_HEADER, documentCacheControl } from '@/shared/visitor';

const PERMANENT_REDIRECT = 308;

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const userAgent = request.headers.get(USER_AGENT_HEADER);

  const renamedPath = await renamedTitlePath({ pathname, userAgent });
  if (renamedPath) {
    return NextResponse.redirect(new URL(renamedPath, request.url), PERMANENT_REDIRECT);
  }

  const response = NextResponse.next();
  if (IS_PRODUCTION_SITE && isPersonPath(pathname)) {
    const cacheControl = documentCacheControl({
      userAgent,
      hasLocaleCookie: request.cookies.has(LOCALE_COOKIE),
    });
    response.headers.set(CACHE_CONTROL_HEADER, cacheControl);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/:section(people|movies|shows)/:page',
      missing: [
        { type: 'header', key: 'rsc' },
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'next-router-segment-prefetch' },
        { type: 'header', key: 'next-router-state-tree' },
      ],
    },
  ],
};
