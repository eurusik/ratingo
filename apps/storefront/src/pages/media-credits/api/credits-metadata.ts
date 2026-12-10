import type { Metadata } from 'next';
import type { MediaType } from '@/shared/api';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import { creditsViewRoute, type CreditsView } from '../model/credits-view';
import { loadCreditsTitle } from './load-credits';

export async function creditsMetadata(
  type: MediaType,
  slug: string,
  view: CreditsView,
  locale: Locale,
): Promise<Metadata> {
  const { title, slug: canonicalSlug } = await loadCreditsTitle(type, slug);
  const dict = getDictionary(locale).credits;
  return {
    title: interpolate(dict.pageTitle, { title }),
    description: interpolate(dict.metaDescription, { title }),
    alternates: { canonical: creditsViewRoute(view, type, canonicalSlug) },
  };
}
