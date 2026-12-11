import type { Metadata } from 'next';
import { RouteTranslationScope, getRequestLocale } from '@/app/entrypoint';
import { HomePage, homeMetadata } from '@/pages/home';

export async function generateMetadata(): Promise<Metadata> {
  return homeMetadata(await getRequestLocale());
}

export default async function HomeRoute() {
  return (
    <RouteTranslationScope
      namespaces={[
        'details',
        'episodes',
        'home',
        'library',
        'markEpisode',
        'rail',
        'release',
        'shelveShow',
      ]}
    >
      <HomePage locale={await getRequestLocale()} />
    </RouteTranslationScope>
  );
}
