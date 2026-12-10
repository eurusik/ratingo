import type { Metadata } from 'next';
import type { MediaType } from '@/shared/api';
import { mediaCastRoute, mediaCrewRoute } from '@/shared/config';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import type { CreditsView } from '../model/credits-view';
import { loadCreditsTitle } from './load-credits';

const CANONICAL_ROUTE = { cast: mediaCastRoute, crew: mediaCrewRoute } as const;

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
    alternates: { canonical: CANONICAL_ROUTE[view](type, canonicalSlug) },
  };
}
