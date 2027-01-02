import { MIN_RATINGS_FOR_AVERAGE } from '@/features/community-rating';
import type { MediaType, MovieDetails, ShowDetails } from '@/shared/api';
import { SITE_URL, mediaRoute } from '@/shared/config';
import { DEFAULT_LOCALE, getDictionary } from '@/shared/i18n';
import { sameTitle, yearFromDate } from '@/shared/lib';
import { toCredits, type CreditName } from './credits';
import { browseHrefFor } from './details-routes';

export type JsonLdData = Record<string, unknown>;

const ACTOR_LIMIT = 5;
const RATING_SCALE = 100;
const LOWEST_RATING = 0;

const TMDB_TITLE_URLS: Record<MediaType, string> = {
  movie: 'https://www.themoviedb.org/movie/',
  show: 'https://www.themoviedb.org/tv/',
};

interface TitlePage {
  type: MediaType;
  slug: string;
  title: string;
}

function titleUrl(type: MediaType, slug: string): string {
  return `${SITE_URL}${mediaRoute(type, slug)}`;
}

function alternateNames({
  title,
  originalTitle,
  englishTitle,
}: MovieDetails | ShowDetails): string[] | undefined {
  const names = [title];
  for (const candidate of [originalTitle, englishTitle]) {
    const name = candidate?.trim();
    if (name && !names.some((known) => sameTitle(known, name))) names.push(name);
  }
  const alternates = names.slice(1);
  return alternates.length > 0 ? alternates : undefined;
}

function identity(type: MediaType, media: MovieDetails | ShowDetails): JsonLdData {
  return {
    name: media.title,
    alternateName: alternateNames(media),
    url: titleUrl(type, media.slug),
    sameAs: [`${TMDB_TITLE_URLS[type]}${media.tmdbId}`],
  };
}

function aggregateRating(media: MovieDetails | ShowDetails): JsonLdData | undefined {
  const average = media.stats?.communityAverageRating;
  const count = media.stats?.communityRatingCount;
  if (average == null || count == null || count < MIN_RATINGS_FOR_AVERAGE) return undefined;
  return {
    '@type': 'AggregateRating',
    ratingValue: average,
    bestRating: RATING_SCALE,
    worstRating: LOWEST_RATING,
    ratingCount: count,
  };
}

function people(credited: CreditName[]): JsonLdData[] | undefined {
  return credited.length > 0
    ? credited.map(({ name }) => ({ '@type': 'Person', name }))
    : undefined;
}

function absoluteImage(url: string | null | undefined): string | undefined {
  return url?.startsWith('/') ? `${SITE_URL}${url}` : (url ?? undefined);
}

function releaseDateOf({
  releaseDate,
  releaseDateYearOnly,
}: MovieDetails | ShowDetails): string | undefined {
  if (!releaseDate) return undefined;
  return releaseDateYearOnly ? String(yearFromDate(releaseDate)) : releaseDate;
}

export function movieJsonLd(movie: MovieDetails): JsonLdData {
  const credits = toCredits(movie.credits);
  const actors = credits.cast.slice(0, ACTOR_LIMIT);

  return {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    ...identity('movie', movie),
    description: movie.overview ?? undefined,
    image: absoluteImage(movie.poster?.medium ?? movie.backdrop?.large),
    datePublished: releaseDateOf(movie),
    contentRating: movie.ageRating ?? undefined,
    genre: (movie.genres ?? []).map((genre) => genre.name),
    aggregateRating: aggregateRating(movie),
    director: people(credits.directors),
    actor: people(actors),
  };
}

export function showJsonLd(show: ShowDetails): JsonLdData {
  return {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    ...identity('show', show),
    description: show.overview ?? undefined,
    image: absoluteImage(show.poster?.medium),
    startDate: releaseDateOf(show),
    endDate: show.lastAirDate ?? undefined,
    numberOfSeasons: show.totalSeasons ?? undefined,
    numberOfEpisodes: show.totalEpisodes ?? undefined,
    contentRating: show.ageRating ?? undefined,
    genre: (show.genres ?? []).map((genre) => genre.name),
    aggregateRating: aggregateRating(show),
  };
}

export function breadcrumbJsonLd({ type, slug, title }: TitlePage): JsonLdData {
  const crumbs = [
    {
      name: getDictionary(DEFAULT_LOCALE).details.breadcrumb[type],
      item: `${SITE_URL}${browseHrefFor(type)}`,
    },
    { name: title, item: titleUrl(type, slug) },
  ];

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      ...crumb,
    })),
  };
}
