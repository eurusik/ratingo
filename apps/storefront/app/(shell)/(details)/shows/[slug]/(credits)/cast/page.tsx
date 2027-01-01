import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { MediaCreditsPage, creditsMetadata } from '@/pages/media-credits';
import { AfterNavigationTransition } from '@/shared/ui';

interface CastRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CastRouteProps): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  return creditsMetadata('show', slug, 'cast', locale);
}

export default async function CastRoute({ params }: CastRouteProps) {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  return (
    <AfterNavigationTransition>
      <MediaCreditsPage type="show" slug={slug} view="cast" locale={locale} />
    </AfterNavigationTransition>
  );
}
