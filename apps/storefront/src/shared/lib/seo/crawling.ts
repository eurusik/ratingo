import type { MetadataRoute } from 'next';
import {
  MODERATION_ROUTE,
  MY_ROUTE,
  NOTIFICATIONS_ROUTE,
  OFFLINE_ROUTE,
  SETTINGS_ROUTE,
} from '@/shared/config';

const LEGACY_PRIVATE_PATHS = ['/admin', '/activity', '/saved'];

const DISALLOWED_PATHS = [
  ...LEGACY_PRIVATE_PATHS,
  '/auth',
  '/api',
  '/serwist',
  OFFLINE_ROUTE,
  SETTINGS_ROUTE,
  MY_ROUTE,
  NOTIFICATIONS_ROUTE,
  MODERATION_ROUTE,
];

export function buildRobots(siteUrl: string, indexingEnabled: boolean): MetadataRoute.Robots {
  if (!indexingEnabled) {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }

  return {
    rules: [{ userAgent: '*', allow: '/', disallow: DISALLOWED_PATHS }],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
