import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { NextConfig } from 'next';
import { withSerwist } from '@serwist/turbopack';
import { HTML_LIMITED_BOT_UA_RE } from 'next/dist/shared/lib/router/utils/html-bots';

const DEFAULT_ADMIN_ORIGIN = 'https://admin.ratingo.top';
const TRAILING_SLASHES = /\/+$/;
const ADMIN_ORIGIN = (process.env.ADMIN_ORIGIN?.trim() || DEFAULT_ADMIN_ORIGIN).replace(
  TRAILING_SLASHES,
  '',
);

const BUILD_REVISION =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || randomUUID();

const API_PROXY_ORIGIN = process.env.API_PROXY_ORIGIN?.trim().replace(TRAILING_SLASHES, '');

const API_PROXY = API_PROXY_ORIGIN
  ? [{ source: '/api/:path*', destination: `${API_PROXY_ORIGIN}/api/:path*` }]
  : [];

const LEGACY_REDIRECTS = [
  { source: '/browse/shows', destination: '/browse/shows-trending', permanent: true },
  { source: '/browse/movies', destination: '/browse/movies-trending', permanent: true },
  { source: '/saved', destination: '/my?list=plan', permanent: false },
  {
    source: '/activity',
    has: [{ type: 'query' as const, key: 'tab', value: 'history' }],
    destination: '/my?list=history',
    permanent: false,
  },
  { source: '/activity', destination: '/my', permanent: false },
];

const HIDDEN_UNTIL_PORTED = [
  { source: '/journal', destination: '/', permanent: false },
  { source: '/journal/:path*', destination: '/', permanent: false },
  { source: '/about', destination: '/', permanent: false },
];

const MOVED_TO_ADMIN_HOST = [
  { source: '/admin', destination: `${ADMIN_ORIGIN}/admin`, permanent: false },
  { source: '/admin/:path*', destination: `${ADMIN_ORIGIN}/admin/:path*`, permanent: false },
];

const ICON_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';

const ICON_PATHS = ['/icons/:path*', '/favicon.ico', '/manifest.webmanifest'];

const DYNAMIC_PAGE_REUSE_SECONDS = process.env.NODE_ENV === 'production' ? 300 : 0;

const CRAWLERS_NEEDING_METADATA_IN_HEAD = new RegExp(
  `${HTML_LIMITED_BOT_UA_RE.source}|Googlebot`,
  'i',
);

const LARGEST_PROXIED_UPLOAD_BYTES = 12 * 1024 * 1024;

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../..'),
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BUILD_REVISION: BUILD_REVISION },
  htmlLimitedBots: CRAWLERS_NEEDING_METADATA_IN_HEAD,
  expireTime: 3600,
  cacheComponents: true,
  partialPrefetching: false,
  experimental: {
    staleTimes: { dynamic: DYNAMIC_PAGE_REUSE_SECONDS },
    isrFlushToDisk: false,
    proxyClientMaxBodySize: LARGEST_PROXIED_UPLOAD_BYTES,
  },
  transpilePackages: ['@ratingo/web-core', '@ratingo/ui', '@ratingo/node-telemetry'],
  async redirects() {
    return [...LEGACY_REDIRECTS, ...HIDDEN_UNTIL_PORTED, ...MOVED_TO_ADMIN_HOST];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
      ...ICON_PATHS.map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: ICON_CACHE_CONTROL }],
      })),
    ];
  },
  async rewrites() {
    return [
      { source: '/sw.js', destination: '/serwist/sw.js' },
      { source: '/sw.js.map', destination: '/serwist/sw.js.map' },
      ...API_PROXY,
    ];
  },
};

export default withSerwist(nextConfig);
