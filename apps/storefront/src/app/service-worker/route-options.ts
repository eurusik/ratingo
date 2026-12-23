import { OFFLINE_ROUTE, buildRevision } from '@/shared/config';

const UNPRECACHED_FILES = [
  '**/node_modules/**/*',
  '**/static/media/!(offline.*).svg',
  'public/screenshots/**',
  'public/og-image.png',
];

export const serviceWorkerRouteOptions = {
  swSrc: 'src/app/service-worker/sw.ts',
  additionalPrecacheEntries: [{ url: OFFLINE_ROUTE, revision: buildRevision() }],
  globIgnores: UNPRECACHED_FILES,
  esbuildOptions: { define: { OFFLINE_FALLBACK_URL: JSON.stringify(OFFLINE_ROUTE) } },
  useNativeEsbuild: true,
};
