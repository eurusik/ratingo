import type { NextRequest } from 'next/server';
import { renamedTitlePath } from '@/app/title-redirects';
import { proxy } from '../proxy';

jest.mock('@/app/title-redirects', () => ({ renamedTitlePath: jest.fn() }));
jest.mock('@/shared/config', () => ({
  ...jest.requireActual('@/shared/config'),
  IS_PRODUCTION_SITE: true,
}));
jest.mock('next/server', () => ({
  NextResponse: {
    next: () => ({ status: 200, headers: new Map() }),
    redirect: (url: URL, status: number) => ({
      status,
      headers: new Map([['location', url.href]]),
    }),
  },
}));

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

function open(path: string) {
  const url = new URL(path, 'https://ratingo.top');
  return proxy({
    url: url.href,
    nextUrl: url,
    headers: new Map([['user-agent', GOOGLEBOT]]),
    cookies: new Map(),
  } as unknown as NextRequest);
}

describe('proxy', () => {
  beforeEach(() => jest.mocked(renamedTitlePath).mockReset().mockResolvedValue(null));

  it('answers an old title address with a permanent redirect', async () => {
    jest.mocked(renamedTitlePath).mockResolvedValue('/movies/pochatok');

    const response = await open('/movies/inception?region=US');

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('https://ratingo.top/movies/pochatok');
  });

  it('opens the current title address and leaves its caching to the page', async () => {
    const response = await open('/movies/pochatok');

    expect(response.status).toBe(200);
    expect(response.headers.has('cache-control')).toBe(false);
  });

  it('lets the edge keep a person page', async () => {
    const response = await open('/people/287-brad-pitt');

    expect(response.headers.get('cache-control')).toContain('s-maxage=300');
  });
});
