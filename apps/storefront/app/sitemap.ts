import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';
import { generateSitemap } from '@/app/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  cacheLife({ stale: 300, revalidate: 1800, expire: 86400 });
  return generateSitemap();
}
