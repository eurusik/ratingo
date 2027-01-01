import { type TmdbMovieResponse, type TmdbShowResponse } from '../types/tmdb-api.types';

import { movieCertifications, showCertifications, toAgeRating } from './tmdb-certification.mapper';

const release = (type: number, certification?: string) => ({
  type,
  certification,
  release_date: '2024-03-01',
});

const movie = (results: unknown) =>
  ({ release_dates: results && { results } }) as unknown as TmdbMovieResponse;
const show = (results: unknown) =>
  ({ content_ratings: results && { results } }) as unknown as TmdbShowResponse;

describe('toAgeRating', () => {
  it.each([
    ['16+', '16+'],
    ['16', '16+'],
    [' 12 ', '12+'],
    ['0', '0+'],
    ['ДА', '0+'],
    ['За', '0+'],
    ['PG-13', null],
    ['21', null],
    ['', null],
    [undefined, null],
  ])('reads %p as %p', (certification, rating) => {
    expect(toAgeRating(certification)).toBe(rating);
  });
});

describe('movieCertifications', () => {
  it('takes the Ukrainian and the American rating', () => {
    expect(
      movieCertifications(
        movie([
          { iso_3166_1: 'US', release_dates: [release(1, 'NR'), release(3, 'PG-13')] },
          { iso_3166_1: 'UA', release_dates: [release(3, ''), release(4, '12')] },
          { iso_3166_1: 'DE', release_dates: [release(3, '16')] },
        ]),
      ),
    ).toEqual({ ageRating: '12+', usCertification: 'PG-13' });
  });

  it('knows that TMDB has no rating', () => {
    expect(movieCertifications(movie([]))).toEqual({ ageRating: null, usCertification: null });
  });

  it('says nothing when the answer has no releases', () => {
    expect(movieCertifications(movie(undefined))).toEqual({});
  });
});

describe('showCertifications', () => {
  it('reads content ratings by country', () => {
    expect(
      showCertifications(
        show([
          { iso_3166_1: 'US', rating: 'TV-MA' },
          { iso_3166_1: 'UA', rating: '18+' },
        ]),
      ),
    ).toEqual({ ageRating: '18+', usCertification: 'TV-MA' });
  });

  it('says nothing when the answer has no ratings', () => {
    expect(showCertifications(show(undefined))).toEqual({});
  });
});
