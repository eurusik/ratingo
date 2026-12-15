import { notFound, permanentRedirect } from 'next/navigation';
import { resolveTitleSlug, type MediaType } from '@/shared/api';
import { mediaRoute } from '@/shared/config';

export interface PendingTitle {
  type: MediaType;
  slug: string;
  tmdbId: number;
  title: string;
}

export async function pendingTitleOrRedirect(type: MediaType, slug: string): Promise<PendingTitle> {
  const resolution = await resolveTitleSlug(type, slug);
  if (!resolution) notFound();

  if (resolution.status === 'ready') {
    if (resolution.slug === slug) notFound();
    permanentRedirect(mediaRoute(type, resolution.slug));
  }

  if (resolution.tmdbId === undefined || resolution.title === undefined) notFound();
  return { type, slug: resolution.slug, tmdbId: resolution.tmdbId, title: resolution.title };
}
