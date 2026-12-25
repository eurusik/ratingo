import type { MovieDetails } from '@/shared/api';
import { movieJsonLd } from './details-seo';

const MOVIE = {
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
