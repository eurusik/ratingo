import type { Metadata } from 'next';
import type { PersonPage } from '@/shared/api';
import { BRAND_NAME, SITE_URL, personRoute } from '@/shared/config';
import { DEFAULT_LOCALE, getDictionary } from '@/shared/i18n';
import { truncateAtWord } from '@/shared/lib';
import { personSummary } from './person-summary';

export type JsonLdData = Record<string, unknown>;

const SITE_TITLE_SUFFIX = ` | ${BRAND_NAME}`;
const SEO_TITLE_MAX_LENGTH = 60 - SITE_TITLE_SUFFIX.length;
const SEO_DESCRIPTION_MAX_LENGTH = 160;
const PROFILE_IMAGE_SIZE = { width: 500, height: 750 };
const TMDB_PERSON_URL = 'https://www.themoviedb.org/person/';
const UKRAINIAN = 'uk';
const WIKIPEDIA = 'wikipedia';

function ukrainianBiography(person: PersonPage): string | undefined {
  const text = person.biography?.replace(/\s+/g, ' ').trim();
  return text && person.biographyLanguage === UKRAINIAN ? text : undefined;
}

function wikipediaArticle(person: PersonPage): string[] {
  return person.biographySource === WIKIPEDIA && person.biographySourceUrl
    ? [person.biographySourceUrl]
    : [];
}

function seoTitle(name: string): string {
  const withKeywords = `${name}: ${getDictionary(DEFAULT_LOCALE).seo.person.titleKeywords}`;
  return withKeywords.length <= SEO_TITLE_MAX_LENGTH ? withKeywords : name;
}

function seoDescription(person: PersonPage): string {
  const fallback = `${person.name}. ${getDictionary(DEFAULT_LOCALE).seo.person.fallback}`;
  const described =
    ukrainianBiography(person) ?? personSummary(person, SEO_DESCRIPTION_MAX_LENGTH) ?? fallback;
  return truncateAtWord(described, SEO_DESCRIPTION_MAX_LENGTH);
}

export function personMetadata(person: PersonPage): Metadata {
  const title = seoTitle(person.name);
  const description = seoDescription(person);
  const image = person.profile?.large;

  return {
    title,
    description,
    alternates: { canonical: personRoute(person.tmdbId, person.slug) },
    ...(person.isStub ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: `${person.name}${SITE_TITLE_SUFFIX}`,
      description,
      type: 'profile',
      images: image ? [{ url: image, ...PROFILE_IMAGE_SIZE }] : [],
    },
    twitter: {
      card: 'summary',
      title: person.name,
      description,
      images: image ? [image] : [],
    },
  };
}

export function personJsonLd(person: PersonPage): JsonLdData {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: person.name,
    url: `${SITE_URL}${personRoute(person.tmdbId, person.slug)}`,
    image: person.profile?.large ?? undefined,
    description:
      ukrainianBiography(person) ?? personSummary(person, SEO_DESCRIPTION_MAX_LENGTH),
    birthDate: person.birthday ?? undefined,
    deathDate: person.deathday ?? undefined,
    birthPlace: person.placeOfBirth ? { '@type': 'Place', name: person.placeOfBirth } : undefined,
    sameAs: [`${TMDB_PERSON_URL}${person.tmdbId}`, ...wikipediaArticle(person)],
  };
}
