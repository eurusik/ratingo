import type { Metadata } from 'next';
import { loadMovieBySlug, loadShowBySlug } from '@/shared/api';
import { createMediaMetadata } from '@/shared/lib';
import { pendingTitleOrRedirect, type PendingTitle } from './resolve-missing-title';

function pendingTitleMetadata(title: PendingTitle): Metadata {
  return { title: title.title, robots: { index: false, follow: false } };
}

export async function movieDetailsMetadata(slug: string): Promise<Metadata> {
  const movie = await loadMovieBySlug(slug);
  if (!movie) return pendingTitleMetadata(await pendingTitleOrRedirect('movie', slug));
  return createMediaMetadata(movie, { type: 'movie', slug });
}

export async function showDetailsMetadata(slug: string): Promise<Metadata> {
  const show = await loadShowBySlug(slug);
  if (!show) return pendingTitleMetadata(await pendingTitleOrRedirect('show', slug));
  return createMediaMetadata(show, { type: 'show', slug });
}
