import { INTERNAL_API_HEADER } from '@ratingo/web-core/api';

const LOCAL_API_ORIGIN = 'http://localhost:3001';
const TRAILING_SLASHES = /\/+$/;

function withoutTrailingSlashes(url: string): string {
  return url.replace(TRAILING_SLASHES, '');
}

const API_ORIGIN = withoutTrailingSlashes(process.env.NEXT_PUBLIC_API_URL || LOCAL_API_ORIGIN);

export const API_BASE_URL = `${API_ORIGIN}/api`;

const SERVER_API_ORIGIN = withoutTrailingSlashes(process.env.API_INTERNAL_URL || API_ORIGIN);

export const SERVER_API_BASE_URL = `${SERVER_API_ORIGIN}/api`;

const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET?.trim();

export const SERVER_API_HEADERS: Readonly<Record<string, string>> = INTERNAL_API_SECRET
  ? { [INTERNAL_API_HEADER]: INTERNAL_API_SECRET }
  : {};

const LEGACY_ADMIN_URL = 'https://ratingo.top/admin';

export const ADMIN_URL = process.env.NEXT_PUBLIC_ADMIN_URL || LEGACY_ADMIN_URL;

const PRODUCTION_HOST = 'ratingo.top';

export const SITE_URL = withoutTrailingSlashes(
  process.env.NEXT_PUBLIC_APP_URL?.trim() || `https://${PRODUCTION_HOST}`,
);

export const IS_PRODUCTION_SITE = process.env.APP_ENV === 'production';

const configuredOnProductionSite = (value: string | undefined): string | null =>
  IS_PRODUCTION_SITE ? value?.trim() || null : null;

export const GA_MEASUREMENT_ID = configuredOnProductionSite(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
);

export const CLARITY_PROJECT_ID = configuredOnProductionSite(
  process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID,
);

export const SERVICE_WORKER_ENABLED = process.env.NODE_ENV === 'production';

export const NAVIGATION_DEBUG_ENABLED = process.env.NEXT_PUBLIC_NAVIGATION_DEBUG === 'true';

export const CLIENT_BUILD_REVISION = process.env.NEXT_PUBLIC_BUILD_REVISION || 'local';

export function buildRevision(): string {
  return (
    process.env.VERCEL_GIT_COMMIT_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || crypto.randomUUID()
  );
}

const TMDB_IMAGE_ORIGIN = 'https://image.tmdb.org/t/p';
const IMAGE_PROXY_ORIGIN = process.env.NEXT_PUBLIC_IMAGE_PROXY_ORIGIN;

export const TMDB_IMAGE_BASE_URL = IMAGE_PROXY_ORIGIN
  ? `${withoutTrailingSlashes(IMAGE_PROXY_ORIGIN)}/tmdb`
  : TMDB_IMAGE_ORIGIN;

export const TVMAZE_IMAGE_PROXY_BASE_URL = IMAGE_PROXY_ORIGIN
  ? `${withoutTrailingSlashes(IMAGE_PROXY_ORIGIN)}/tvmaze/`
  : null;
