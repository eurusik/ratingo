import fc from 'fast-check';

import { buildTmdbUrl } from './tmdb-url.util';

describe('buildTmdbUrl', () => {
  it('appends every query value in order and keeps the path', () => {
    expect(
      buildTmdbUrl('https://api.themoviedb.org/3/tv/1396', {
        api_key: 'k',
        language: 'uk-UA',
        append_to_response: 'aggregate_credits',
      }),
    ).toBe(
      'https://api.themoviedb.org/3/tv/1396?api_key=k&language=uk-UA&append_to_response=aggregate_credits',
    );
  });

  it('round-trips any query value through the URL encoding', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string({ minLength: 1 }), fc.string()), (query) => {
        const url = new URL(buildTmdbUrl('https://api.themoviedb.org/3/movie/1', query));
        expect(Object.fromEntries(url.searchParams)).toEqual(query);
      }),
    );
  });
});
