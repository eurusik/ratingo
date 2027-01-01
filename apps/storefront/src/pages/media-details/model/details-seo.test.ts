import type { MovieDetails, ShowDetails } from '@/shared/api';
import { breadcrumbJsonLd, movieJsonLd, showJsonLd } from './details-seo';

jest.mock('@/shared/config', () => ({
  ...jest.requireActual<object>('@/shared/config'),
  SITE_URL: 'https://ratingo.top',
}));

const MOVIE = {
  tmdbId: 1368337,
  slug: 'odisseia-2026',
  title: 'Одіссея',
  genres: [],
  stats: { ratingoScore: 83, communityAverageRating: 86.3, communityRatingCount: 3 },
  credits: {
    cast: [
      { personId: 'tmdb:2', name: 'Том Голланд', character: '', order: 1 },
      { personId: 'tmdb:1', name: 'Метт Деймон', character: '', order: 0 },
    ],
    crew: [
      { personId: 'tmdb:3', name: 'Крістофер Нолан', job: 'Director', department: 'Directing' },
    ],
  },
} as unknown as MovieDetails;

describe('movieJsonLd', () => {
  it('rates with the community average and its own vote count', () => {
    expect(movieJsonLd(MOVIE).aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 86.3,
      bestRating: 100,
      worstRating: 0,
      ratingCount: 3,
    });
  });

  it('gives the release day, or only the year when the day is not known', () => {
    const released = { ...MOVIE, releaseDate: '1937-01-01' };
    expect(movieJsonLd(released).datePublished).toBe('1937-01-01');
    expect(movieJsonLd({ ...released, releaseDateYearOnly: true }).datePublished).toBe('1937');
    expect(movieJsonLd({ ...MOVIE, releaseDate: null }).datePublished).toBeUndefined();
  });

  it.each([0, 1])('leaves the rating out with only %i ratings', (communityRatingCount) => {
    const barelyRated = { ...MOVIE, stats: { ...MOVIE.stats, communityRatingCount } };
    expect(movieJsonLd(barelyRated as MovieDetails).aggregateRating).toBeUndefined();
  });

  it('lists actors in billing order and directors from the crew', () => {
    const jsonLd = movieJsonLd(MOVIE);
    expect(jsonLd.actor).toEqual([
      { '@type': 'Person', name: 'Метт Деймон' },
      { '@type': 'Person', name: 'Том Голланд' },
    ]);
    expect(jsonLd.director).toEqual([{ '@type': 'Person', name: 'Крістофер Нолан' }]);
  });
});

describe('the picture', () => {
  const pictured = (medium: string) =>
    ({ ...MOVIE, poster: { medium } }) as unknown as MovieDetails & ShowDetails;

  it.each([
    ['https://img.ratingo.top/tmdb/w500/a.jpg', 'https://img.ratingo.top/tmdb/w500/a.jpg'],
    ['/api/media-images/w500/a.jpg', 'https://ratingo.top/api/media-images/w500/a.jpg'],
  ])('has a full address: %s', (medium, address) => {
    expect(movieJsonLd(pictured(medium)).image).toBe(address);
    expect(showJsonLd(pictured(medium)).image).toBe(address);
  });

  it('is left out when there is none', () => {
    expect(movieJsonLd(MOVIE).image).toBeUndefined();
  });
});

describe('title identity', () => {
  const named = (names: Partial<MovieDetails>) => movieJsonLd({ ...MOVIE, ...names });

  it('links the movie page and its TMDB record', () => {
    expect(movieJsonLd(MOVIE)).toMatchObject({
      name: 'Одіссея',
      url: 'https://ratingo.top/movies/odisseia-2026',
      sameAs: ['https://www.themoviedb.org/movie/1368337'],
    });
  });

  it('links the show page and its TMDB record', () => {
    const show = { ...MOVIE, slug: 'andor-2022', tmdbId: 83867 } as unknown as ShowDetails;

    expect(showJsonLd(show)).toMatchObject({
      url: 'https://ratingo.top/shows/andor-2022',
      sameAs: ['https://www.themoviedb.org/tv/83867'],
    });
  });

  it('adds the original and the English title as other names', () => {
    expect(
      named({ title: 'Магічна битва', originalTitle: '呪術廻戦', englishTitle: 'Jujutsu Kaisen' })
        .alternateName,
    ).toEqual(['呪術廻戦', 'Jujutsu Kaisen']);
  });

  it('never repeats a name', () => {
    expect(
      named({ originalTitle: 'The Odyssey', englishTitle: 'the odyssey ' }).alternateName,
    ).toEqual(['The Odyssey']);
    expect(
      named({ title: 'Tenet', originalTitle: 'Tenet', englishTitle: null }).alternateName,
    ).toBeUndefined();
  });
});

describe('breadcrumbJsonLd', () => {
  it.each([
    ['movie', 'Фільми', 'browse/movies-trending', 'movies/dune'],
    ['show', 'Серіали', 'browse/shows-trending', 'shows/dune'],
  ] as const)('leads from the %s catalog to the title', (type, catalog, catalogPath, path) => {
    expect(breadcrumbJsonLd({ type, slug: 'dune', title: 'Дюна' })).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: catalog,
          item: `https://ratingo.top/${catalogPath}`,
        },
        { '@type': 'ListItem', position: 2, name: 'Дюна', item: `https://ratingo.top/${path}` },
      ],
    });
  });
});
