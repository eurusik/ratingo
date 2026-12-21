import { HttpStatus } from '@nestjs/common';

import { TmdbApiException } from '@/common/exceptions/external-api.exception';

import { TmdbResolverAdapter } from './tmdb-resolver.adapter';

// We mock the entire ResilientHttpClient module so we can control httpClient.get()
// without making real HTTP requests.
const mockGet = jest.fn();

jest.mock('@/common/http/resilient-http.client', () => {
  return {
    ResilientHttpClient: jest.fn().mockImplementation(() => ({
      get: mockGet,
    })),
    // Re-export HttpError as a real class so instanceof checks work
    HttpError: class HttpError extends Error {
      status: number;
      constructor(message: string, status: number) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
      }
    },
  };
});

const fakeConfig = {
  apiUrl: 'https://api.themoviedb.org/3',
  apiKey: 'test-api-key',
};

describe('TmdbResolverAdapter', () => {
  let adapter: TmdbResolverAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new TmdbResolverAdapter(fakeConfig as any);
  });

  describe('findByImdbId', () => {
    it('returns {tmdbId, type: movie} when movie results exist', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          movie_results: [{ id: 550 }],
          tv_results: [],
        },
      });

      const result = await adapter.findByImdbId('tt0000001');

      expect(result).toEqual({ tmdbId: 550, type: 'movie' });
    });

    it('returns {tmdbId, type: show} when only tv results exist', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          movie_results: [],
          tv_results: [{ id: 1399 }],
        },
      });

      const result = await adapter.findByImdbId('tt1234567');

      expect(result).toEqual({ tmdbId: 1399, type: 'show' });
    });

    it('movie takes precedence over tv when both results are present', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          movie_results: [{ id: 550 }],
          tv_results: [{ id: 1399 }],
        },
      });

      const result = await adapter.findByImdbId('tt0000001');

      expect(result).toEqual({ tmdbId: 550, type: 'movie' });
    });

    it('returns null when both movie and tv results are empty', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          movie_results: [],
          tv_results: [],
        },
      });

      const result = await adapter.findByImdbId('tt9999999');

      expect(result).toBeNull();
    });

    it('returns null on TMDB 404 — catches TmdbApiException with NOT_FOUND statusCode', async () => {
      // The adapter's fetch() throws TmdbApiException for NOT_FOUND.
      // findByImdbId catches that specific exception and returns null.
      mockGet.mockImplementation(() => {
        throw new TmdbApiException('Resource not found', HttpStatus.NOT_FOUND);
      });

      const result = await adapter.findByImdbId('tt0000000');

      expect(result).toBeNull();
    });

    it('rethrows non-404 TmdbApiException from TMDB API', async () => {
      mockGet.mockImplementation(() => {
        throw new TmdbApiException('Service unavailable', HttpStatus.SERVICE_UNAVAILABLE);
      });

      await expect(adapter.findByImdbId('tt0000001')).rejects.toThrow(TmdbApiException);
    });

    it('calls the correct TMDB Find endpoint with imdb_id external_source and api_key', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { movie_results: [{ id: 550 }], tv_results: [] },
      });

      await adapter.findByImdbId('tt0000001');

      const [urlArg] = mockGet.mock.calls[0];
      expect(urlArg).toContain('/find/tt0000001');
      expect(urlArg).toContain('external_source=imdb_id');
      expect(urlArg).toContain('api_key=test-api-key');
    });

    it('throws TmdbApiException with SERVICE_UNAVAILABLE on retryable failure from client', async () => {
      // httpClient.get() returns a failed retryable result (network error after retries)
      mockGet.mockResolvedValue({
        success: false,
        data: null,
        error: new Error('Timeout'),
        isRetryable: true,
      });

      await expect(adapter.findByImdbId('tt0000001')).rejects.toThrow(TmdbApiException);
    });

    it('throws TmdbApiException on non-retryable non-404 HTTP error from client', async () => {
      // httpClient.get() returns a non-success, non-retryable result for a non-404 error
      const { HttpError } = jest.requireMock('@/common/http/resilient-http.client');
      const httpError = new HttpError('403 Forbidden', 403);

      mockGet.mockResolvedValue({
        success: false,
        data: null,
        error: httpError,
        isRetryable: false,
      });

      await expect(adapter.findByImdbId('tt0000001')).rejects.toThrow(TmdbApiException);
    });

    it('returns null when client returns non-success with 404 HttpError', async () => {
      // The adapter's fetch() converts a 404 HttpError into TmdbApiException(NOT_FOUND),
      // then findByImdbId catches TmdbApiException with NOT_FOUND statusCode and returns null.
      const { HttpError } = jest.requireMock('@/common/http/resilient-http.client');
      const httpError = new HttpError('404 Not Found', HttpStatus.NOT_FOUND);

      mockGet.mockResolvedValue({
        success: false,
        data: null,
        error: httpError,
        isRetryable: false,
      });

      const result = await adapter.findByImdbId('tt0000001');

      expect(result).toBeNull();
    });
  });

  describe('checkExists', () => {
    it('returns true for a movie that exists (HTTP 200)', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { id: 550 },
      });

      const result = await adapter.checkExists(550, 'movie');

      expect(result).toBe(true);
    });

    it('returns true for a show that exists (HTTP 200)', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { id: 1399 },
      });

      const result = await adapter.checkExists(1399, 'show');

      expect(result).toBe(true);
    });

    it('returns false for a movie that does not exist (TMDB 404)', async () => {
      mockGet.mockImplementation(() => {
        throw new TmdbApiException('Resource not found', HttpStatus.NOT_FOUND);
      });

      const result = await adapter.checkExists(99999, 'movie');

      expect(result).toBe(false);
    });

    it('returns false for a show that does not exist (TMDB 404)', async () => {
      mockGet.mockImplementation(() => {
        throw new TmdbApiException('Resource not found', HttpStatus.NOT_FOUND);
      });

      const result = await adapter.checkExists(99999, 'show');

      expect(result).toBe(false);
    });

    it('rethrows non-404 TmdbApiException', async () => {
      mockGet.mockImplementation(() => {
        throw new TmdbApiException('Internal server error', HttpStatus.INTERNAL_SERVER_ERROR);
      });

      await expect(adapter.checkExists(550, 'movie')).rejects.toThrow(TmdbApiException);
    });

    it('calls /movie/{id} endpoint for movie type', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { id: 550 },
      });

      await adapter.checkExists(550, 'movie');

      const [urlArg] = mockGet.mock.calls[0];
      expect(urlArg).toContain('/movie/550');
    });

    it('calls /tv/{id} endpoint for show type', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { id: 1399 },
      });

      await adapter.checkExists(1399, 'show');

      const [urlArg] = mockGet.mock.calls[0];
      expect(urlArg).toContain('/tv/1399');
    });

    it('rethrows unexpected errors that are not TmdbApiException', async () => {
      const networkError = new Error('Network failure');
      mockGet.mockImplementation(() => {
        throw networkError;
      });

      await expect(adapter.checkExists(550, 'movie')).rejects.toThrow('Network failure');
    });

    it('includes api_key in the checkExists URL', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { id: 550 },
      });

      await adapter.checkExists(550, 'movie');

      const [urlArg] = mockGet.mock.calls[0];
      expect(urlArg).toContain('api_key=test-api-key');
    });
  });
  describe('searchCandidates', () => {
    it('searches the given type in Ukrainian and maps the results', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          results: [
            {
              id: 1399,
              name: 'Гра престолів',
              original_name: 'Game of Thrones',
              first_air_date: '2011-04-17',
              poster_path: '/got.jpg',
              popularity: 300,
            },
            { id: 2, name: 'Same', original_name: 'Same', popularity: 1 },
            { id: 3, popularity: 50 },
          ],
        },
      });

      const result = await adapter.searchCandidates({
        title: 'Game of Thrones',
        type: 'show',
        limit: 6,
      });

      expect(result).toEqual([
        {
          tmdbId: 1399,
          type: 'show',
          title: 'Гра престолів',
          originalTitle: 'Game of Thrones',
          year: 2011,
          posterPath: '/got.jpg',
        },
        {
          tmdbId: 2,
          type: 'show',
          title: 'Same',
          originalTitle: null,
          year: null,
          posterPath: null,
        },
      ]);
      const url = new URL(mockGet.mock.calls[0][0]);
      expect(url.pathname).toBe('/3/search/tv');
      expect(url.searchParams.get('language')).toBe('uk-UA');
      expect(url.searchParams.get('query')).toBe('Game of Thrones');
    });

    it('searches movies and shows when the type is unknown, most popular first, up to the limit', async () => {
      mockGet
        .mockResolvedValueOnce({
          success: true,
          data: { results: [{ id: 10, title: 'Film', popularity: 5 }] },
        })
        .mockResolvedValueOnce({
          success: true,
          data: {
            results: [
              { id: 20, name: 'Show', popularity: 9 },
              { id: 21, name: 'Other', popularity: 1 },
            ],
          },
        });

      const result = await adapter.searchCandidates({ title: 'x', type: null, limit: 2 });

      expect(result.map(({ tmdbId, type }) => `${type}:${tmdbId}`)).toEqual([
        'show:20',
        'movie:10',
      ]);
    });
  });

  describe('searchCandidates when one search fails', () => {
    it('returns the results of the search that worked', async () => {
      mockGet
        .mockResolvedValueOnce({ success: false, error: new Error('boom'), isRetryable: false })
        .mockResolvedValueOnce({
          success: true,
          data: { results: [{ id: 20, name: '', original_name: 'Original Only' }] },
        });

      const result = await adapter.searchCandidates({ title: 'x', type: null, limit: 6 });

      expect(result).toEqual([
        {
          tmdbId: 20,
          type: 'show',
          title: 'Original Only',
          originalTitle: null,
          year: null,
          posterPath: null,
        },
      ]);
    });

    it('fails when every search fails', async () => {
      mockGet.mockResolvedValue({ success: false, error: new Error('boom'), isRetryable: false });
      await expect(
        adapter.searchCandidates({ title: 'x', type: null, limit: 6 }),
      ).rejects.toThrow();
    });
  });

  describe('searchByTitle', () => {
    it('searches /search/tv with first_air_date_year and returns the title match', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          results: [
            { id: 1, name: 'Tulsa', original_name: 'Tulsa', first_air_date: '2022-03-01' },
            {
              id: 153312,
              name: 'Tulsa King',
              original_name: 'Tulsa King',
              first_air_date: '2022-11-13',
            },
          ],
        },
      });

      const result = await adapter.searchByTitle({ title: 'Tulsa King', year: 2022, type: 'show' });

      expect(result).toEqual({ tmdbId: 153312, type: 'show' });
      const url = new URL(mockGet.mock.calls[0][0]);
      expect(url.pathname).toBe('/3/search/tv');
      expect(url.searchParams.get('query')).toBe('Tulsa King');
      expect(url.searchParams.get('first_air_date_year')).toBe('2022');
    });

    it('retries without the year filter when the filtered search has no match', async () => {
      mockGet
        .mockResolvedValueOnce({ success: true, data: { results: [] } })
        .mockResolvedValueOnce({
          success: true,
          data: { results: [{ id: 550, title: 'Fight Club', release_date: '1999-10-15' }] },
        });

      const result = await adapter.searchByTitle({
        title: 'Fight Club',
        year: 2000,
        type: 'movie',
      });

      expect(result).toEqual({ tmdbId: 550, type: 'movie' });
      expect(new URL(mockGet.mock.calls[0][0]).searchParams.get('year')).toBe('2000');
      expect(new URL(mockGet.mock.calls[1][0]).searchParams.has('year')).toBe(false);
    });

    it('falls back to the Ukrainian title when the original one is romanized', async () => {
      mockGet
        .mockResolvedValueOnce({
          success: true,
          data: {
            results: [
              {
                id: 129,
                title: 'Spirited Away',
                original_title: '千と千尋の神隠し',
                release_date: '2001-07-20',
              },
            ],
          },
        })
        .mockResolvedValueOnce({ success: true, data: { results: [] } })
        .mockResolvedValueOnce({
          success: true,
          data: {
            results: [
              {
                id: 129,
                title: 'Віднесені привидами',
                original_title: '千と千尋の神隠し',
                release_date: '2001-07-20',
              },
            ],
          },
        });

      const result = await adapter.searchByTitle({
        title: 'Sen to Chihiro no kamikakushi',
        localTitle: 'Віднесені привидами',
        year: 2001,
        type: 'movie',
      });

      expect(result).toEqual({ tmdbId: 129, type: 'movie' });
      const local = new URL(mockGet.mock.calls[2][0]);
      expect(local.searchParams.get('query')).toBe('Віднесені привидами');
      expect(local.searchParams.get('language')).toBe('uk-UA');
    });

    it('searches a Russian local title in Russian', async () => {
      mockGet.mockResolvedValue({ success: true, data: { results: [] } });

      await adapter.searchByTitle({
        title: 'Sen to Chihiro no kamikakushi',
        localTitle: 'Унесённые призраками',
        year: 2001,
        type: 'movie',
      });

      expect(mockGet).toHaveBeenCalledTimes(4);
      expect(new URL(mockGet.mock.calls[2][0]).searchParams.get('language')).toBe('ru-RU');
    });

    it('skips the local search when the local title equals the searched one', async () => {
      mockGet.mockResolvedValue({ success: true, data: { results: [] } });

      await adapter.searchByTitle({
        title: 'Ти – Космос',
        localTitle: 'Ти – Космос',
        year: 2025,
        type: 'movie',
      });

      expect(mockGet).toHaveBeenCalledTimes(2);
    });

    it('searches without a year filter when the year is the year of a watched episode', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: {
          results: [
            { id: 4614, name: 'NCIS', original_name: 'NCIS', first_air_date: '2003-09-23' },
          ],
        },
      });

      const result = await adapter.searchByTitle({
        title: 'NCIS',
        year: 2026,
        type: 'show',
        yearSource: 'episode',
      });

      expect(result).toEqual({ tmdbId: 4614, type: 'show' });
      expect(mockGet).toHaveBeenCalledTimes(1);
      expect(new URL(mockGet.mock.calls[0][0]).searchParams.has('first_air_date_year')).toBe(false);
    });

    it('returns null when neither search has a matching title', async () => {
      mockGet.mockResolvedValue({
        success: true,
        data: { results: [{ id: 9, title: 'Something Else', release_date: '1999-01-01' }] },
      });

      await expect(
        adapter.searchByTitle({ title: 'Fight Club', year: 1999, type: 'movie' }),
      ).resolves.toBeNull();
      expect(mockGet).toHaveBeenCalledTimes(2);
    });
  });
});
