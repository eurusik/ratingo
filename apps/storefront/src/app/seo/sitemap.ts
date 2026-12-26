import { cacheLife } from 'next/cache';
import { BROWSE_CATEGORY_SLUGS } from '@/pages/browse';
import { configureStorefrontApi, sitemapApi, type SitemapMediaKind } from '@/shared/api';
import {
  BROWSE_ROUTE,
  CALENDAR_ROUTE,
  IS_PRODUCTION_SITE,
  SITE_URL,
  mediaRoute,
  type MediaKind,
} from '@/shared/config';
import { buildSitemapIndexXml, buildSitemapXml } from '@/shared/lib';

const SITEMAP_FILES_ROUTE = '/sitemaps';
const URL_COUNT_ALERT = 45_000;
const RETRY_AFTER_SECONDS = 600;

const FILE_LIFETIME_SECONDS = 1800;
const FILE_CACHE_CONTROL = `public, max-age=0, s-maxage=${FILE_LIFETIME_SECONDS}`;
const UNCACHED = { 'Cache-Control': 'no-store' };

const ROUTE_KINDS: Record<SitemapMediaKind, MediaKind> = { movies: 'movie', shows: 'show' };

const FILE_BUILDERS = new Map<string, () => string | Promise<string>>([
  ['pages.xml', pagesXml],
  ['movies.xml', () => cachedTitlesXml('movies')],
  ['shows.xml', () => cachedTitlesXml('shows')],
]);

function pagesXml(): string {
  const browsePages = BROWSE_CATEGORY_SLUGS.map((slug) => `${SITE_URL}${BROWSE_ROUTE}/${slug}`);
  return buildSitemapXml([SITE_URL, `${SITE_URL}${CALENDAR_ROUTE}`, ...browsePages]);
}

async function buildTitlesXml(kind: SitemapMediaKind): Promise<string> {
  configureStorefrontApi();
  const items = await sitemapApi.getMedia(kind);
  if (items.length > URL_COUNT_ALERT) {
    console.error(`Sitemap: ${kind} has ${items.length} URLs, Google reads at most 50000 per file`);
  }
  return buildSitemapXml(
    items.map(({ slug }) => `${SITE_URL}${mediaRoute(ROUTE_KINDS[kind], slug)}`),
  );
}

async function cachedTitlesXml(kind: SitemapMediaKind): Promise<string> {
  'use cache';
  cacheLife({ stale: 300, revalidate: FILE_LIFETIME_SECONDS, expire: 86400 });

  try {
    return await buildTitlesXml(kind);
  } catch (error) {
    console.error(`Sitemap: failed to build ${kind}`, error);
    throw error;
  }
}

function xmlResponse(xml: string): Response {
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': FILE_CACHE_CONTROL,
    },
  });
}

function notFound(): Response {
  return new Response(null, { status: 404, headers: UNCACHED });
}

function temporarilyUnavailable(): Response {
  return new Response(null, {
    status: 503,
    headers: { ...UNCACHED, 'Retry-After': String(RETRY_AFTER_SECONDS) },
  });
}

export function respondWithSitemapIndex(): Response {
  if (!IS_PRODUCTION_SITE) return notFound();
  const files = [...FILE_BUILDERS.keys()];
  return xmlResponse(
    buildSitemapIndexXml(files.map((file) => `${SITE_URL}${SITEMAP_FILES_ROUTE}/${file}`)),
  );
}

export async function respondWithSitemapFile(file: string): Promise<Response> {
  const buildFile = IS_PRODUCTION_SITE ? FILE_BUILDERS.get(file) : undefined;
  if (!buildFile) return notFound();

  try {
    return xmlResponse(await buildFile());
  } catch {
    return temporarilyUnavailable();
  }
}
