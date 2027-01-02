import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { MdblistAdapter } from './mdblist.adapter';
import mdblistConfig from '@/config/mdblist.config';
import { MediaType } from '@/common/enums/media-type.enum';
import { MdblistApiException } from '@/common/exceptions/external-api.exception';
import { noSupplementalRatings } from '@/modules/ingestion/domain/ports/supplemental-ratings.port';

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock ResilientHttpClient to disable retries in tests
jest.mock('@/common/http/resilient-http.client', () => {
  const original = jest.requireActual('@/common/http/resilient-http.client');
  return {
    ...original,
    ResilientHttpClient: class MockResilientHttpClient {
      async fetch<T>(
        url: string,
        options?: RequestInit,
      ): Promise<{
        data: T | null;
        success: boolean;
        attempts: number;
        error?: Error;
        isRetryable?: boolean;
      }> {
        try {
          const response = await fetch(url, options);
          if (!response.ok) {
            const error = new original.HttpError(
              `${response.status} ${response.statusText}`,
              response.status,
              response.headers,
            );
            return {
              data: null,
              success: false,
              attempts: 1,
              error,
              isRetryable: original.isRetryableError(error),
            };
          }
          const data = await response.json();
          return { data, success: true, attempts: 1 };
        } catch (error: any) {
          return {
            data: null,
            success: false,
            attempts: 1,
            error,
            isRetryable: true,
          };
        }
      }
      async get<T>(url: string, headers?: HeadersInit) {
        return this.fetch<T>(url, { method: 'GET', headers });
      }
    },
    HttpError: original.HttpError,
    isRetryableError: original.isRetryableError,
  };
});

describe('MdblistAdapter', () => {
  let adapter: MdblistAdapter;

  const mockConfig = {
    apiKey: 'test-api-key',
    apiUrl: 'https://api.mdblist.com',
  };

  beforeEach(async () => {
    mockFetch.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MdblistAdapter,
        { provide: mdblistConfig.KEY, useValue: mockConfig },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    adapter = module.get<MdblistAdapter>(MdblistAdapter);
  });

  describe('getSupplementalRatings', () => {
    it('parses IMDb, critics and audience ratings from ratings array', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            title: 'Euphoria',
            ratings: [
              { source: 'imdb', value: 8.2, score: 82, votes: 298241, url: 6 },
              { source: 'metacritic', value: 70, score: 70, votes: 45, url: '/x' },
              { source: 'tomatoes', value: 78, score: 78, votes: 241, url: '/tv/euphoria' },
              { source: 'popcorn', value: 76, score: 76, votes: null, url: '/tv/euphoria' },
            ],
          }),
      });

      const result = await adapter.getSupplementalRatings(85552, MediaType.SHOW);

      expect(result).toEqual({
        imdbRating: 8.2,
        imdbVotes: 298241,
        rottenTomatoesCritics: 78,
        rottenTomatoesAudience: 76,
      });
    });

    const imdbOf = async (entry: Record<string, unknown>) => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ ratings: [{ source: 'imdb', url: 8, ...entry }] }),
      });
      const { imdbRating, imdbVotes } = await adapter.getSupplementalRatings(1, MediaType.MOVIE);
      return { imdbRating, imdbVotes };
    };

    it('takes the 0-10 IMDb value of tmdb movie 1623160, not its 0-100 score', async () => {
      await expect(imdbOf({ value: 7.5, score: 75, votes: 32791 })).resolves.toEqual({
        imdbRating: 7.5,
        imdbVotes: 32791,
      });
    });

    it.each([
      ['no rating yet', { value: null, score: null, votes: null }],
      ['a zero rating', { value: 0, score: 0, votes: 0 }],
      ['a rating above the scale', { value: 75, score: 75, votes: 32791 }],
      ['a rating that is not a number', { value: 'N/A', score: null, votes: 12 }],
      ['votes without a rating', { value: null, score: null, votes: 12 }],
      ['only a 0-100 score', { value: null, score: 75, votes: 12 }],
    ])('returns no IMDb rating and no votes for %s', async (_case, entry) => {
      await expect(imdbOf(entry)).resolves.toEqual({ imdbRating: null, imdbVotes: null });
    });

    it.each([null, undefined, 0, -3, 1.5, 2 ** 31])(
      'keeps the IMDb rating without votes when votes are %s',
      async (votes) => {
        await expect(imdbOf({ value: 6.8, score: 68, votes })).resolves.toEqual({
          imdbRating: 6.8,
          imdbVotes: null,
        });
      },
    );

    it('uses /tmdb/show/:id path for shows', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ ratings: [] }),
      });

      await adapter.getSupplementalRatings(85552, MediaType.SHOW);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/tmdb/show/85552'),
        expect.anything(),
      );
    });

    it('uses /tmdb/movie/:id path for movies', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ ratings: [] }),
      });

      await adapter.getSupplementalRatings(550, MediaType.MOVIE);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/tmdb/movie/550'),
        expect.anything(),
      );
    });

    it('passes apikey as query param', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ ratings: [] }),
      });

      await adapter.getSupplementalRatings(550, MediaType.MOVIE);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('apikey=test-api-key'),
        expect.anything(),
      );
    });

    it('returns null fields when source entries are missing', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            ratings: [{ source: 'letterboxd', value: 4.0, score: 80, votes: 100, url: null }],
          }),
      });

      const result = await adapter.getSupplementalRatings(1, MediaType.MOVIE);
      expect(result).toEqual(noSupplementalRatings());
    });

    it('returns null fields when rating value is null', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            ratings: [
              { source: 'tomatoes', value: null, score: null, votes: null, url: null },
              { source: 'popcorn', value: null, score: null, votes: null, url: null },
            ],
          }),
      });

      const result = await adapter.getSupplementalRatings(1, MediaType.MOVIE);
      expect(result).toEqual(noSupplementalRatings());
    });

    it('clamps out-of-range scores to 0-100', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            ratings: [
              { source: 'tomatoes', value: 120, score: 120, votes: null, url: null },
              { source: 'popcorn', value: -5, score: -5, votes: null, url: null },
            ],
          }),
      });

      const result = await adapter.getSupplementalRatings(1, MediaType.MOVIE);
      expect(result).toMatchObject({ rottenTomatoesCritics: 100, rottenTomatoesAudience: 0 });
    });

    it('returns null fields on 404 (genuine not-found)', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        headers: new Headers(),
      });

      const result = await adapter.getSupplementalRatings(1, MediaType.MOVIE);
      expect(result).toEqual(noSupplementalRatings());
    });

    it.each([401, 403, 429, 500, 503])(
      'throws on HTTP %i instead of returning nulls',
      async (status) => {
        mockFetch.mockResolvedValue({
          ok: false,
          status,
          statusText: 'Error',
          headers: new Headers(),
        });

        await expect(adapter.getSupplementalRatings(1, MediaType.MOVIE)).rejects.toMatchObject({
          details: { statusCode: status },
        });
      },
    );

    it('throws on network failure', async () => {
      mockFetch.mockRejectedValue(new Error('network down'));

      await expect(adapter.getSupplementalRatings(1, MediaType.MOVIE)).rejects.toBeInstanceOf(
        MdblistApiException,
      );
    });

    it('returns null fields and does not fetch for invalid tmdbId', async () => {
      const cases: Array<number> = [0, -1, NaN, 1.5, 2 ** 31];
      for (const badId of cases) {
        mockFetch.mockReset();
        const result = await adapter.getSupplementalRatings(badId, MediaType.MOVIE);
        expect(result).toEqual(noSupplementalRatings());
        expect(mockFetch).not.toHaveBeenCalled();
      }
    });

    it('returns null fields and does not fetch for invalid media type', async () => {
      const result = await adapter.getSupplementalRatings(123, 'invalid' as MediaType);
      expect(result).toEqual(noSupplementalRatings());
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('rejects prototype keys as media type (prototype-pollution defence)', async () => {
      // Without hasOwnProperty check, `'toString' in TYPE_PATH` returns true
      // and TYPE_PATH['toString'] would template a native function into the URL.
      for (const key of ['toString', 'constructor', 'hasOwnProperty']) {
        mockFetch.mockReset();
        const result = await adapter.getSupplementalRatings(1, key as unknown as MediaType);
        expect(result).toEqual(noSupplementalRatings());
        expect(mockFetch).not.toHaveBeenCalled();
      }
    });

    it('throws and does not fetch when API key is not configured', async () => {
      const moduleWithoutKey: TestingModule = await Test.createTestingModule({
        providers: [
          MdblistAdapter,
          { provide: mdblistConfig.KEY, useValue: { apiKey: undefined, apiUrl: 'x' } },
          { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        ],
      }).compile();

      const adapterNoKey = moduleWithoutKey.get<MdblistAdapter>(MdblistAdapter);

      expect(adapterNoKey.isConfigured()).toBe(false);
      await expect(adapterNoKey.getSupplementalRatings(1, MediaType.MOVIE)).rejects.toBeInstanceOf(
        MdblistApiException,
      );
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('isConfigured is true when API key is set', () => {
      expect(adapter.isConfigured()).toBe(true);
    });
  });
});
