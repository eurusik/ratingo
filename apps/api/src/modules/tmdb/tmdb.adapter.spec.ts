import { HttpStatus } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { TmdbAdapter } from './tmdb.adapter';
import tmdbConfig from '@/config/tmdb.config';
import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';
import { buildTmdbPersonFixture } from './__fixtures__/tmdb-person.testing';

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock TmdbMapper - can be configured per test
const mockToDomain = jest.fn();

jest.mock('./mappers/tmdb.mapper', () => ({
  TmdbMapper: {
    toDomain: (data: any, type: any) => mockToDomain(data, type),
    toSeasonEpisodes: jest.requireActual('./mappers/tmdb.mapper').TmdbMapper.toSeasonEpisodes,
  },
}));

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

describe('TmdbAdapter', () => {
  let adapter: TmdbAdapter;

  const mockConfig = {
    apiKey: 'test-api-key',
    apiUrl: 'https://api.themoviedb.org/3',
  };

  beforeEach(async () => {
    mockFetch.mockReset();
    mockToDomain.mockReset();
    // Default mock implementation
    mockToDomain.mockImplementation((data, type) => ({
      type,
      title: data.title || data.name,
      externalIds: { tmdbId: data.id },
      popularity: data.popularity,
      credits: { cast: [], crew: [] },
    }));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TmdbAdapter,
        { provide: tmdbConfig.KEY, useValue: mockConfig },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    adapter = module.get<TmdbAdapter>(TmdbAdapter);
  });

  describe('getMovie', () => {
    it('should fetch movie with correct URL and params', async () => {
      const mockMovieData = {
        id: 550,
        title: 'Fight Club',
        popularity: 100,
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockMovieData),
      });

      const result = await adapter.getMovie(550);

      expect(result).not.toBeNull();
      expect(result?.title).toBe('Fight Club');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/movie/550'),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('api_key=test-api-key'),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('language=uk-UA'),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('include_video_language=uk%2Cen'),
        expect.anything(),
      );
    });

    it('should return null when movie not found (404)', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      const result = await adapter.getMovie(999999);

      expect(result).toBeNull();
    });

    it('should throw on other errors', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      await expect(adapter.getMovie(550)).rejects.toThrow(TmdbApiException);
    });

    it.each([
      ['movie', () => adapter.getMovie(550)],
      ['tv', () => adapter.getShow(550)],
    ])('should ask for %s pictures without text in the same request', async (path, sync) => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 550, title: 'Test', name: 'Test' }),
      });

      await sync();

      const url = new URL(mockFetch.mock.calls[0][0]);
      expect(url.pathname).toContain(`/${path}/550`);
      expect(url.searchParams.get('append_to_response')?.split(',')).toContain('images');
      expect(url.searchParams.get('include_image_language')).toBe('null');
    });

    it('should include append_to_response params', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 550, title: 'Test' }),
      });

      await adapter.getMovie(550);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('append_to_response='),
        expect.anything(),
      );
    });

    it('should return fallback object when mapper returns null (no localization)', async () => {
      const mockMovieData = {
        id: 12345,
        title: 'Nosferatu',
        original_title: 'Nosferatu',
        imdb_id: 'tt1234567',
        poster_path: '/poster.jpg',
        backdrop_path: '/backdrop.jpg',
        vote_average: 7.5,
        vote_count: 1000,
        popularity: 50,
        release_date: '2024-12-25',
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockMovieData),
      });

      // Mapper returns null (no Ukrainian localization)
      mockToDomain.mockReturnValue(null);

      const result = await adapter.getMovie(12345);

      expect(result).not.toBeNull();
      expect(result?.title).toBe('Nosferatu');
      expect(result?.externalIds.tmdbId).toBe(12345);
      expect(result?.type).toBe(MediaType.MOVIE);
      expect(result?.posterPath).toBe('/poster.jpg');
    });

    it('should preserve originCountries and originalLanguage in fallback path', async () => {
      const mockMovieData = {
        id: 12345,
        title: 'Nosferatu',
        original_title: 'Nosferatu',
        original_language: 'de',
        production_countries: [{ iso_3166_1: 'DE' }, { iso_3166_1: 'US' }],
        poster_path: '/poster.jpg',
        vote_average: 7.5,
        vote_count: 1000,
        popularity: 50,
        release_date: '2024-12-25',
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockMovieData),
      });

      // Mapper returns null - fallback should still preserve origin metadata
      mockToDomain.mockReturnValue(null);

      const result = await adapter.getMovie(12345);

      expect(result).not.toBeNull();
      expect(result?.originCountries).toEqual(['DE', 'US']);
      expect(result?.originalLanguage).toBe('de');
    });

    it('should throw a retryable error when TMDB returns an empty body', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(null),
      });

      await expect(adapter.getMovie(99999)).rejects.toMatchObject({
        details: { statusCode: HttpStatus.BAD_GATEWAY },
      });
      expect(mockToDomain).not.toHaveBeenCalled();
    });
  });

  describe('getShow', () => {
    it('should fetch show with correct URL', async () => {
      const mockShowData = {
        id: 1000,
        name: 'Breaking Bad',
        popularity: 200,
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockShowData),
      });

      const result = await adapter.getShow(1000);

      expect(result).not.toBeNull();
      expect(result?.title).toBe('Breaking Bad');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/tv/1000'),
        expect.anything(),
      );
    });

    it('should return null when show not found', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      const result = await adapter.getShow(999999);

      expect(result).toBeNull();
    });

    it('should throw on other errors', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      await expect(adapter.getShow(1000)).rejects.toThrow(TmdbApiException);
    });

    it('should return fallback object when mapper returns null (no localization)', async () => {
      const mockShowData = {
        id: 54321,
        name: 'Some Show',
        original_name: 'Original Show Name',
        poster_path: '/show-poster.jpg',
        backdrop_path: '/show-backdrop.jpg',
        vote_average: 8.0,
        vote_count: 500,
        popularity: 75,
        first_air_date: '2024-01-01',
        external_ids: { imdb_id: 'tt9999999' },
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockShowData),
      });

      mockToDomain.mockReturnValue(null);

      const result = await adapter.getShow(54321);

      expect(result).not.toBeNull();
      expect(result?.title).toBe('Some Show');
      expect(result?.externalIds.tmdbId).toBe(54321);
      expect(result?.type).toBe(MediaType.SHOW);
      expect(result?.releaseDate).toEqual(new Date('2024-01-01'));
    });

    it('should preserve originCountries and originalLanguage in fallback path', async () => {
      const mockShowData = {
        id: 54321,
        name: 'Korean Drama',
        original_name: '한국 드라마',
        original_language: 'ko',
        origin_country: ['KR'],
        poster_path: '/show-poster.jpg',
        vote_average: 8.5,
        vote_count: 500,
        popularity: 75,
        first_air_date: '2024-01-01',
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockShowData),
      });

      // Mapper returns null - fallback should still preserve origin metadata
      mockToDomain.mockReturnValue(null);

      const result = await adapter.getShow(54321);

      expect(result).not.toBeNull();
      expect(result?.originCountries).toEqual(['KR']);
      expect(result?.originalLanguage).toBe('ko');
    });
  });

  describe('TMDB changes', () => {
    it('lists changed show ids for a day without a language', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [{ id: 45790 }, { id: 1 }], total_pages: 23 }),
      });

      const page = await adapter.changesFetcher.getChangedShowIds('2026-12-13', 2);

      expect(page).toEqual({ tmdbIds: [45790, 1], totalPages: 23 });
      const url = String(mockFetch.mock.calls[0][0]);
      expect(url).toContain('/tv/changes?');
      expect(url).toContain('start_date=2026-12-13');
      expect(url).toContain('page=2');
      expect(url).not.toContain('language=');
    });

    it('keeps season changes with their season number and exact time', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            changes: [
              { key: 'images', items: [{ time: '2026-12-03 16:37:22 UTC', value: {} }] },
              {
                key: 'season',
                items: [
                  {
                    time: '2026-12-02 00:40:13 UTC',
                    value: { season_id: 451151, season_number: 6 },
                  },
                  { time: '2026-12-02 00:41:00 UTC' },
                ],
              },
            ],
          }),
      });

      const changes = await adapter.changesFetcher.getShowSeasonChanges(
        45790,
        '2026-11-30',
        '2026-12-13',
      );

      expect(changes).toEqual([
        { seasonNumber: 6, changedAt: new Date('2026-12-02T00:40:13.000Z') },
      ]);
      const url = String(mockFetch.mock.calls[0][0]);
      expect(url).toContain('/tv/45790/changes?');
      expect(url).toContain('end_date=2026-12-13');
    });

    it('treats a show TMDB no longer has as unchanged', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' });

      await expect(
        adapter.changesFetcher.getShowSeasonChanges(1, '2026-12-13', '2026-12-13'),
      ).resolves.toEqual([]);
    });
  });

  describe('fullCreditsFetcher.getFullCredits', () => {
    const respondWith = (body: unknown) =>
      mockFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve(body) });

    it('fetches the movie with its credits in one call', async () => {
      respondWith({
        id: 603,
        credits: {
          cast: [
            { id: 6384, name: 'Keanu Reeves', character: 'Neo', order: 0, profile_path: null },
          ],
          crew: [{ id: 9339, name: 'Lilly Wachowski', job: 'Director', department: 'Directing' }],
        },
      });

      const credits = await adapter.fullCreditsFetcher.getFullCredits(603, MediaType.MOVIE);

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/movie\/603\?.*append_to_response=credits/),
        expect.anything(),
      );
      expect(credits?.cast?.map((member) => member.characters)).toEqual([['Neo']]);
      expect(credits?.crew?.map((member) => member.job)).toEqual(['Director']);
    });

    it('fetches the show with its aggregate credits and keeps the creators', async () => {
      respondWith({
        id: 1396,
        created_by: [{ id: 66633, name: 'Vince Gilligan', profile_path: null }],
        aggregate_credits: {
          cast: [
            {
              id: 17419,
              name: 'Bryan Cranston',
              order: 0,
              total_episode_count: 62,
              roles: [{ character: 'Walter White', episode_count: 62 }],
              profile_path: null,
            },
          ],
          crew: [],
        },
      });

      const credits = await adapter.fullCreditsFetcher.getFullCredits(1396, MediaType.SHOW);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/tv\/1396\?.*append_to_response=aggregate_credits/),
        expect.anything(),
      );
      expect(credits?.cast?.[0]).toMatchObject({ personTmdbId: 17419, episodeCount: 62 });
      expect(credits?.crew).toEqual([
        expect.objectContaining({ personTmdbId: 66633, job: 'Creator', department: 'Writing' }),
      ]);
    });

    it('returns null when TMDB no longer has the title', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' });

      await expect(
        adapter.fullCreditsFetcher.getFullCredits(1, MediaType.MOVIE),
      ).resolves.toBeNull();
    });

    it('throws on other errors', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 500, statusText: 'Server Error' });

      await expect(adapter.fullCreditsFetcher.getFullCredits(1, MediaType.SHOW)).rejects.toThrow(
        TmdbApiException,
      );
    });
  });

  describe('getTrending', () => {
    it('should fetch trending and filter by media type', async () => {
      const mockTrendingData = {
        results: [
          { id: 1, media_type: 'movie' },
          { id: 2, media_type: 'tv' },
          { id: 3, media_type: 'person' }, // Should be filtered out
        ],
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockTrendingData),
      });

      const result = await adapter.getTrending(1);

      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { tmdbId: 1, type: MediaType.MOVIE },
        { tmdbId: 2, type: MediaType.SHOW },
      ]);
    });

    it('should use movie endpoint when type is MOVIE', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      await adapter.getTrending(1, MediaType.MOVIE);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/trending/movie/day'),
        expect.anything(),
      );
    });

    it('should use tv endpoint when type is SHOW', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      await adapter.getTrending(1, MediaType.SHOW);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/trending/tv/day'),
        expect.anything(),
      );
    });

    it('should use correct endpoint', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      await adapter.getTrending(2);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/trending/all/day'),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('page=2'), expect.anything());
    });

    it('should use default page 1', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      await adapter.getTrending();

      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('page=1'), expect.anything());
    });

    it('should handle empty results', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      const result = await adapter.getTrending();

      expect(result).toEqual([]);
    });

    it('should handle missing results field', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({}),
      });

      const result = await adapter.getTrending();

      expect(result).toEqual([]);
    });
  });

  describe('getNowPlayingIds', () => {
    it('should fetch all pages until total_pages and return aggregated IDs', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            page: 1,
            total_pages: 2,
            results: [{ id: 101 }, { id: 102 }],
          }),
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            page: 2,
            total_pages: 2,
            results: [{ id: 103 }, { id: 104 }],
          }),
      });

      const result = await adapter.getNowPlayingIds();

      expect(result).toHaveLength(4);
      expect(result).toEqual([101, 102, 103, 104]);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('page=1'), expect.anything());
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('page=2'), expect.anything());
    });

    it('should stop early if total_pages < limit', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            page: 1,
            total_pages: 1,
            results: [{ id: 101 }],
          }),
      });

      const result = await adapter.getNowPlayingIds();

      expect(result).toHaveLength(1);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('getNewReleaseIds', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should fetch all pages until total_pages and return aggregated IDs', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            page: 1,
            total_pages: 2,
            results: [{ id: 201 }],
          }),
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            page: 2,
            total_pages: 2,
            results: [{ id: 202 }],
          }),
      });

      const result = await adapter.getNewReleaseIds(30, 'US');

      expect(result).toEqual([201, 202]);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/discover/movie'),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('page=1'), expect.anything());
      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('page=2'), expect.anything());
    });

    it('should query popular US theatrical releases with votes and a recent primary release', async () => {
      jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-04T12:00:00Z'));
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ page: 1, total_pages: 1, results: [{ id: 301 }] }),
      });

      await adapter.getNewReleaseIds();

      const params = new URL(mockFetch.mock.calls[0][0]).searchParams;
      expect(Object.fromEntries(params)).toEqual(
        expect.objectContaining({
          region: 'US',
          'release_date.gte': '2026-10-05',
          'release_date.lte': '2026-11-04',
          'primary_release_date.gte': '2026-05-08',
          with_release_type: '3',
          'vote_count.gte': '5',
          sort_by: 'popularity.desc',
          page: '1',
        }),
      );
      expect(params.has('primary_release_date.lte')).toBe(false);
    });

    it('should stop at the page cap and warn when more pages exist', async () => {
      const warnSpy = jest.spyOn((adapter as any).logger, 'warn');
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ page: 1, total_pages: 25, results: [{ id: 1 }] }),
      });

      const result = await adapter.getNewReleaseIds(30, 'US');

      expect(mockFetch).toHaveBeenCalledTimes(10);
      expect(result).toHaveLength(10);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('New releases limit reached'));
    });
  });

  describe('getUpcomingMovieIds', () => {
    const page = (results: Array<{ id: number; popularity?: number }>, totalPages = 1) => ({
      ok: true,
      json: () => Promise.resolve({ page: 1, total_pages: totalPages, results }),
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('queries US and UA theatrical windows and the US digital window without a vote filter', async () => {
      jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-17T12:00:00Z'));
      mockFetch.mockResolvedValue(page([]));

      await adapter.getUpcomingMovieIds();

      const calls = mockFetch.mock.calls.map((c) => Object.fromEntries(new URL(c[0]).searchParams));
      expect(calls).toHaveLength(3);
      expect(calls[0]).toEqual(
        expect.objectContaining({
          region: 'US',
          with_release_type: '3|2',
          'release_date.gte': '2026-11-17',
          'release_date.lte': '2027-05-19',
          'primary_release_date.gte': '2025-11-17',
          sort_by: 'popularity.desc',
        }),
      );
      expect(calls[1]).toEqual(
        expect.objectContaining({
          region: 'UA',
          with_release_type: '3|2',
          'primary_release_date.gte': '2025-11-17',
        }),
      );
      expect(calls[2]).toEqual(
        expect.objectContaining({
          region: 'US',
          with_release_type: '4',
          'release_date.gte': '2026-11-17',
          'release_date.lte': '2027-01-16',
          'primary_release_date.gte': '2025-11-17',
        }),
      );
      calls.forEach((params) => expect(params['vote_count.gte']).toBeUndefined());
    });

    it('merges ids across queries without duplicates', async () => {
      mockFetch
        .mockResolvedValueOnce(
          page([
            { id: 1, popularity: 50 },
            { id: 2, popularity: 40 },
          ]),
        )
        .mockResolvedValueOnce(
          page([
            { id: 2, popularity: 30 },
            { id: 3, popularity: 20 },
          ]),
        )
        .mockResolvedValueOnce(
          page([
            { id: 4, popularity: 10 },
            { id: 1, popularity: 9 },
          ]),
        );

      const result = await adapter.getUpcomingMovieIds();

      expect(result).toEqual([1, 2, 3, 4]);
    });

    it('drops items below the popularity floor and stops paging once it is reached', async () => {
      mockFetch
        .mockResolvedValueOnce(
          page(
            [
              { id: 1, popularity: 12 },
              { id: 2, popularity: 1 },
            ],
            5,
          ),
        )
        .mockResolvedValue(page([]));

      const result = await adapter.getUpcomingMovieIds(5);

      expect(result).toEqual([1]);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('treats a missing popularity as below the floor', async () => {
      mockFetch.mockResolvedValueOnce(page([{ id: 7 }])).mockResolvedValue(page([]));

      const result = await adapter.getUpcomingMovieIds();

      expect(result).toEqual([]);
    });

    it('caps pagination per query', async () => {
      mockFetch.mockResolvedValue(page([{ id: 1, popularity: 99 }], 25));

      await adapter.getUpcomingMovieIds();

      expect(mockFetch).toHaveBeenCalledTimes(30);
    });
  });

  describe('searchMulti', () => {
    it('should search for movies and shows', async () => {
      const mockResults = {
        results: [
          { id: 1, media_type: 'movie', title: 'Movie 1' },
          { id: 2, media_type: 'tv', name: 'Show 1' },
          { id: 3, media_type: 'person', name: 'Person 1' }, // Should be filtered
        ],
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResults),
      });

      const result = await adapter.searchMulti('test');

      expect(result).toHaveLength(2);
      expect(result[0].type).toBe(MediaType.MOVIE);
      expect(result[1].type).toBe(MediaType.SHOW);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/search/multi'),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('query=test'),
        expect.anything(),
      );
    });

    it('should search with Ukrainian language for localized titles', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      await adapter.searchMulti('Ходячі мерці');

      // Should include language=uk-UA to get Ukrainian titles in results
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('language=uk-UA'),
        expect.anything(),
      );
    });

    it('should map all required fields from search results', async () => {
      const mockResults = {
        results: [
          {
            id: 123,
            media_type: 'movie',
            title: 'Test Movie',
            original_title: 'Original Title',
            release_date: '2024-01-15',
            poster_path: '/poster.jpg',
            vote_average: 8.5,
            vote_count: 1200,
            popularity: 42.5,
          },
        ],
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResults),
      });

      const result = await adapter.searchMulti('test');

      expect(result[0]).toEqual({
        externalIds: { tmdbId: 123 },
        type: MediaType.MOVIE,
        title: 'Test Movie',
        originalTitle: 'Original Title',
        releaseDate: '2024-01-15',
        posterPath: '/poster.jpg',
        rating: 8.5,
        voteCount: 1200,
        popularity: 42.5,
      });
    });
  });

  describe('getSeasonEpisodes', () => {
    it('should fetch and map episodes for a season', async () => {
      const mockSeasonData = {
        id: 100,
        season_number: 1,
        episodes: [
          {
            id: 1001,
            episode_number: 1,
            name: 'Серія 1',
            overview: 'First episode',
            air_date: '2026-01-15',
            runtime: 50,
            still_path: '/still1.jpg',
            vote_average: 7.5,
          },
          {
            id: 1002,
            episode_number: 2,
            name: 'Серія 2',
            overview: null,
            air_date: '2026-01-15',
            runtime: 57,
            still_path: null,
            vote_average: 0,
          },
        ],
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 310537, 'season/1': mockSeasonData }),
      });

      const result = await adapter.getSeasonEpisodes(310537, 1);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        tmdbId: 1001,
        number: 1,
        title: 'Серія 1',
        overview: 'First episode',
        airDate: new Date('2026-01-15T12:00:00.000Z'),
        airDateDayOnly: true,
        runtime: 50,
        stillPath: '/still1.jpg',
        rating: 7.5,
      });
      expect(result[1]).toEqual({
        tmdbId: 1002,
        number: 2,
        title: 'Серія 2',
        overview: null,
        airDate: new Date('2026-01-15T12:00:00.000Z'),
        airDateDayOnly: true,
        runtime: 57,
        stillPath: null,
        rating: null,
      });
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/tv/310537?'),
        expect.anything(),
      );
      expect(new URL(mockFetch.mock.calls[0][0]).searchParams.get('append_to_response')).toBe(
        'season/1',
      );
    });

    it('should return empty array on 404', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      const result = await adapter.getSeasonEpisodes(999999, 1);

      expect(result).toEqual([]);
    });

    it('should return empty array on API error', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      const result = await adapter.getSeasonEpisodes(310537, 1);

      expect(result).toEqual([]);
    });

    it('should return empty array when episodes array is missing', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ id: 310537, 'season/1': { id: 100, season_number: 1 } }),
      });

      const result = await adapter.getSeasonEpisodes(310537, 1);

      expect(result).toEqual([]);
    });
  });

  describe('getSeasonsEpisodes', () => {
    const seasonPayload = (season: number) => ({
      id: season * 100,
      season_number: season,
      episodes: [
        {
          id: season * 1000,
          episode_number: 1,
          name: `Серія ${season}`,
          overview: '',
          air_date: null,
          runtime: null,
          still_path: null,
          vote_average: 0,
        },
      ],
    });
    const okJson = (body: unknown) => ({ ok: true, json: () => Promise.resolve(body) });

    it('appends up to 20 seasons per request and maps each season', async () => {
      const seasons = Array.from({ length: 21 }, (_, index) => index + 1);
      const firstBatch = Object.fromEntries(
        seasons.slice(0, 20).map((season) => [`season/${season}`, seasonPayload(season)]),
      );
      mockFetch
        .mockResolvedValueOnce(okJson({ id: 1, ...firstBatch }))
        .mockResolvedValueOnce(okJson({ id: 1, 'season/21': seasonPayload(21) }));

      const result = await adapter.getSeasonsEpisodes(1399, seasons);

      expect(mockFetch).toHaveBeenCalledTimes(2);
      const firstUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(firstUrl.pathname).toMatch(/\/tv\/1399$/);
      expect(firstUrl.searchParams.get('language')).toBe('uk-UA');
      expect(firstUrl.searchParams.get('append_to_response')).toBe(
        seasons
          .slice(0, 20)
          .map((season) => `season/${season}`)
          .join(','),
      );
      expect(new URL(mockFetch.mock.calls[1][0]).searchParams.get('append_to_response')).toBe(
        'season/21',
      );
      expect(result.failedSeasons).toEqual([]);
      expect(result.episodesBySeason.size).toBe(21);
      expect(result.episodesBySeason.get(21)).toEqual([
        {
          tmdbId: 21000,
          number: 1,
          title: 'Серія 21',
          overview: null,
          airDate: null,
          airDateDayOnly: true,
          runtime: null,
          stillPath: null,
          rating: null,
        },
      ]);
    });

    it('asks for the requested language once', async () => {
      mockFetch.mockResolvedValue(okJson({ id: 1, 'season/3': seasonPayload(3) }));

      await adapter.getSeasonsEpisodes(387, [3], 'en-US');

      expect(new URL(mockFetch.mock.calls[0][0]).searchParams.getAll('language')).toEqual([
        'en-US',
      ]);
    });

    it('leaves out seasons TMDB does not return', async () => {
      mockFetch.mockResolvedValue(okJson({ id: 1, 'season/1': seasonPayload(1) }));

      const result = await adapter.getSeasonsEpisodes(1399, [1, 2]);

      expect([...result.episodesBySeason.keys()]).toEqual([1]);
      expect(result.failedSeasons).toEqual([]);
    });

    it('reports the seasons of a failed batch instead of throwing', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 500, statusText: 'Server Error' });

      const result = await adapter.getSeasonsEpisodes(1399, [1, 2]);

      expect(result.episodesBySeason.size).toBe(0);
      expect(result.failedSeasons).toEqual([1, 2]);
    });

    it('treats a missing show as no data, not a failure', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' });

      const result = await adapter.getSeasonsEpisodes(1399, [1]);

      expect(result).toEqual({
        episodesBySeason: new Map(),
        failedSeasons: [],
        listedSeasons: [],
      });
    });
  });

  describe('getPerson', () => {
    it('requests the person with credits, translations and external ids in Ukrainian', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(buildTmdbPersonFixture()),
      });

      await adapter.getPerson(17419, PERSON_FETCH_MODE.BACKGROUND);

      const url = new URL(mockFetch.mock.calls[0][0]);
      expect(url.pathname).toBe('/3/person/17419');
      expect(url.searchParams.get('append_to_response')).toBe(
        'combined_credits,translations,external_ids',
      );
      expect(url.searchParams.get('language')).toBe('uk-UA');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('returns the normalized person with its credits', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(buildTmdbPersonFixture()),
      });

      const person = await adapter.getPerson(17419, PERSON_FETCH_MODE.INTERACTIVE);

      expect(person).toMatchObject({
        tmdbId: 17419,
        name: 'Bryan Cranston',
        biographyLanguage: 'uk',
      });
      expect(person?.credits).toHaveLength(5);
    });

    it.each([PERSON_FETCH_MODE.INTERACTIVE, PERSON_FETCH_MODE.BACKGROUND])(
      'returns null on a TMDB 404 in %s mode',
      async (mode) => {
        mockFetch.mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' });

        await expect(adapter.getPerson(999999999, mode)).resolves.toBeNull();
      },
    );

    it('throws a TMDB exception with the status on 429', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        headers: new Headers(),
      });

      await expect(adapter.getPerson(17419, PERSON_FETCH_MODE.INTERACTIVE)).rejects.toMatchObject({
        details: { statusCode: 429 },
      });
    });

    it('throws instead of returning no credits when combined_credits is missing', async () => {
      const { combined_credits: _omitted, ...partial } = buildTmdbPersonFixture();
      mockFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve(partial) });

      await expect(adapter.getPerson(17419, PERSON_FETCH_MODE.BACKGROUND)).rejects.toThrow(
        TmdbApiException,
      );
    });

    it('throws instead of inventing a name when TMDB sends none', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(buildTmdbPersonFixture({ name: '  ' })),
      });

      await expect(adapter.getPerson(17419, PERSON_FETCH_MODE.BACKGROUND)).rejects.toThrow(
        TmdbApiException,
      );
    });

    it('throws when TMDB answers with an empty body', async () => {
      mockFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve(null) });

      await expect(adapter.getPerson(17419, PERSON_FETCH_MODE.BACKGROUND)).rejects.toThrow(
        TmdbApiException,
      );
    });
  });

  describe('error handling', () => {
    it('should handle network errors', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      await expect(adapter.getMovie(550)).rejects.toThrow('Failed to communicate with TMDB');
    });
  });
});
