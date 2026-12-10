import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { MediaCreditsPage, creditsMetadata } from '@/pages/media-credits';

interface CastRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CastRouteProps): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  return creditsMetadata('movie', slug, 'cast', locale);
}

export default async function CastRoute({ params }: CastRouteProps) {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  return <MediaCreditsPage type="movie" slug={slug} view="cast" locale={locale} />;
}
