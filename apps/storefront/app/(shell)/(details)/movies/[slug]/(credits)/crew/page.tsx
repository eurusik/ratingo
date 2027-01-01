import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { MediaCreditsPage, creditsMetadata } from '@/pages/media-credits';
import { AfterNavigationTransition } from '@/shared/ui';

interface CrewRouteProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CrewRouteProps): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  return creditsMetadata('movie', slug, 'crew', locale);
}

export default async function CrewRoute({ params }: CrewRouteProps) {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  return (
    <AfterNavigationTransition>
      <MediaCreditsPage type="movie" slug={slug} view="crew" locale={locale} />
    </AfterNavigationTransition>
  );
}
