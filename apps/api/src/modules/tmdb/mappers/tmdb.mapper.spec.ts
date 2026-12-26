import fc from 'fast-check';
import { englishTitleFromTranslations, TmdbMapper } from './tmdb.mapper';
import { MediaType } from '@/common/enums/media-type.enum';
import { VideoLanguageEnum } from '@/common/enums/video.enum';
import { DEFAULT_REGION } from '@/common/constants';
import type { TmdbShowResponse } from '../types/tmdb-api.types';

describe('TmdbMapper', () => {
  const mockMovie = {
    id: 550,
    title: 'Fight Club',
    original_title: 'Fight Club',
    original_language: 'en',
    overview: 'A ticking-time-bomb insomniac...',
    poster_path: '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg',
    backdrop_path: '/hZkgoQYus5vegHoetLkCJzb17zJ.jpg',
    vote_average: 8.4,
    vote_count: 20000,
    popularity: 60.5,
    release_date: '1999-10-15',
    adult: false,
    status: 'Released',
    runtime: 139,
    budget: 63000000,
    revenue: 100853753,
    genres: [{ id: 18, name: 'Drama' }],
    release_dates: {
      results: [
        {
          iso_3166_1: 'US',
          release_dates: [{ type: 3, release_date: '1999-10-15', certification: 'R' }],
        },
        {
          iso_3166_1: DEFAULT_REGION,
          release_dates: [
            { type: 4, release_date: '2000-01-01' }, // Digital
          ],
        },
      ],
    },
    'watch/providers': {
      results: {
        [DEFAULT_REGION]: {
          flatrate: [
            {
              provider_id: 8,
              provider_name: 'Netflix',
              logo_path: '/t2yyOv40HZeVlLkJs8hXc.jpg',
              display_priority: 0,
            },
          ],
        },
      },
    },
  };

  const mockShow = {
    id: 1396,
    name: 'Breaking Bad',
    original_name: 'Breaking Bad',
    original_language: 'en',
    overview: 'High school chemistry teacher...',
    poster_path: '/ggFHVNu6YYI5L9pRwOAyqJenX5p.jpg',
    backdrop_path: '/backdrop.jpg',
    vote_average: 9.5,
    vote_count: 10000,
    popularity: 300.5,
    first_air_date: '2008-01-20',
    last_air_date: '2013-09-29',
    number_of_seasons: 5,
    number_of_episodes: 62,
    status: 'Ended',
    adult: false,
    origin_country: ['US'],
    genres: [{ id: 18, name: 'Drama' }],
    'watch/providers': {
      results: {
        [DEFAULT_REGION]: {
          buy: [
            {
              provider_id: 3,
              provider_name: 'Google Play',
              logo_path: '/pe.jpg',
              display_priority: 1,
            },
          ],
        },
      },
    },
  };

  describe('extractAlternativeTitles', () => {
    it('should return empty array when no alternative_titles data', () => {
      const data = { ...mockMovie, alternative_titles: undefined };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toEqual([]);
    });

    it('should filter by allowed countries (UA, US, RU, GB + origin)', () => {
      const data = {
        ...mockMovie,
        alternative_titles: {
          titles: [
            { iso_3166_1: 'UA', title: 'Бійцівський клуб', type: '' },
            { iso_3166_1: 'JP', title: 'ファイト・クラブ', type: '' },
            { iso_3166_1: 'RU', title: 'Бойцовский клуб', type: '' },
            { iso_3166_1: 'DE', title: 'Fight Club', type: '' },
          ],
        },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toEqual(['Бійцівський клуб', 'Бойцовский клуб']);
    });

    it('should include origin country titles dynamically', () => {
      const data = {
        ...mockMovie,
        production_countries: [{ iso_3166_1: 'KR', name: 'South Korea' }],
        alternative_titles: {
          titles: [
            { iso_3166_1: 'KR', title: '파이트 클럽', type: '' },
            { iso_3166_1: 'JP', title: 'ファイト', type: '' },
          ],
        },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toEqual(['파이트 클럽']);
    });

    it('should deduplicate against primary title and originalTitle', () => {
      const data = {
        ...mockMovie,
        alternative_titles: {
          titles: [
            { iso_3166_1: 'US', title: 'Fight Club', type: '' },
            { iso_3166_1: 'UA', title: 'Бійцівський клуб', type: '' },
          ],
        },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toEqual(['Бійцівський клуб']);
    });

    it('should deduplicate case-insensitively', () => {
      const data = {
        ...mockMovie,
        alternative_titles: {
          titles: [
            { iso_3166_1: 'US', title: 'fight club', type: '' },
            { iso_3166_1: 'GB', title: 'FIGHT CLUB', type: '' },
            { iso_3166_1: 'UA', title: 'Бійцівський клуб', type: '' },
          ],
        },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toEqual(['Бійцівський клуб']);
    });

    it('should cap at MAX_ALT_TITLES (20)', () => {
      const titles = Array.from({ length: 30 }, (_, i) => ({
        iso_3166_1: 'UA',
        title: `Alt Title ${i}`,
        type: '',
      }));
      const data = {
        ...mockMovie,
        alternative_titles: { titles },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toHaveLength(20);
    });

    it('should use results array for TV shows', () => {
      const data = {
        ...mockShow,
        alternative_titles: {
          results: [{ iso_3166_1: 'UA', title: 'Пуститися берега', type: '' }],
        },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.SHOW,
        'Breaking Bad',
        'Breaking Bad',
      );
      expect(result).toEqual(['Пуститися берега']);
    });

    it('should skip empty/whitespace titles', () => {
      const data = {
        ...mockMovie,
        alternative_titles: {
          titles: [
            { iso_3166_1: 'UA', title: '', type: '' },
            { iso_3166_1: 'UA', title: '   ', type: '' },
            { iso_3166_1: 'UA', title: 'Real Title', type: '' },
          ],
        },
      };
      const result = TmdbMapper.extractAlternativeTitles(
        data,
        MediaType.MOVIE,
        'Fight Club',
        'Fight Club',
      );
      expect(result).toEqual(['Real Title']);
    });
  });

  describe('toDomain', () => {
    it('should map a movie correctly', () => {
      const result = TmdbMapper.toDomain(mockMovie, MediaType.MOVIE);

      expect(result).not.toBeNull();
      expect(result).toEqual(
        expect.objectContaining({
          title: 'Fight Club',
          slug: 'fight-club',
          type: MediaType.MOVIE,
          externalIds: { tmdbId: 550, imdbId: null },
          rating: 8.4,
          voteCount: 20000,
          popularity: 60.5,
          status: 'Released',
          details: expect.objectContaining({
            runtime: 139,
            budget: 63000000,
            revenue: 100853753,
            theatricalReleaseDate: new Date('1999-10-15'),
            digitalReleaseDate: new Date('2000-01-01'),
          }),
          credits: expect.objectContaining({
            cast: [],
            crew: [],
          }),
        }),
      );

      expect(result?.genres).toHaveLength(1);
      expect(result?.genres[0]).toEqual({ tmdbId: 18, name: 'Drama', slug: 'drama' });

      expect(result?.watchProvidersRaw).toBeDefined();
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION]).toBeDefined();
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION].flatrate).toHaveLength(1);
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION].flatrate?.[0]).toEqual(
        expect.objectContaining({
          providerId: 8,
          name: 'Netflix',
        }),
      );
    });

    it('should map a show correctly', () => {
      const result = TmdbMapper.toDomain(mockShow, MediaType.SHOW);

      expect(result).not.toBeNull();
      expect(result).toEqual(
        expect.objectContaining({
          title: 'Breaking Bad',
          slug: 'breaking-bad',
          type: MediaType.SHOW,
          externalIds: { tmdbId: 1396, imdbId: null },
          rating: 9.5,
          details: expect.objectContaining({
            totalSeasons: 5,
            totalEpisodes: 62,
            lastAirDate: new Date('2013-09-29'),
          }),
          credits: expect.objectContaining({
            cast: [],
            crew: [],
          }),
        }),
      );

      expect(result?.watchProvidersRaw).toBeDefined();
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION]).toBeDefined();
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION].buy).toHaveLength(1);
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION].buy?.[0].providerId).toBe(3);
    });

    it('leaves a season size unknown when TMDB reports none', () => {
      const showWithSeasons = {
        ...mockShow,
        seasons: [
          { id: 11, season_number: 1, name: 'Season 1', episode_count: 7 },
          { id: 12, season_number: 2, name: 'Season 2', episode_count: 0 },
        ],
      } as unknown as typeof mockShow;

      const seasons = TmdbMapper.toDomain(showWithSeasons, MediaType.SHOW)?.details?.seasons;

      expect(seasons?.map((season) => season.episodeCount)).toEqual([7, undefined]);
    });

    it('should return null only when title is missing', () => {
      // Missing title should return null
      const brokenMovie = { ...mockMovie, title: '' };
      expect(TmdbMapper.toDomain(brokenMovie, MediaType.MOVIE)).toBeNull();

      const brokenShow = { ...mockShow, name: '' };
      expect(TmdbMapper.toDomain(brokenShow, MediaType.SHOW)).toBeNull();
    });

    it('should NOT return null when only overview is missing (preserves origin metadata)', () => {
      // Missing overview should NOT return null - we want to preserve originCountries/originalLanguage
      const movieNoOverview = { ...mockMovie, overview: '' };
      const movieResult = TmdbMapper.toDomain(movieNoOverview, MediaType.MOVIE);
      expect(movieResult).not.toBeNull();
      expect(movieResult?.title).toBe('Fight Club');
      // Empty overview becomes null in mapper (data.overview || null)
      expect(movieResult?.overview).toBeNull();

      const showNoOverview = { ...mockShow, overview: '' };
      const showResult = TmdbMapper.toDomain(showNoOverview, MediaType.SHOW);
      expect(showResult).not.toBeNull();
      expect(showResult?.title).toBe('Breaking Bad');
    });

    it('should preserve originCountries and originalLanguage even without overview', () => {
      const movieWithOrigin = {
        ...mockMovie,
        overview: '', // No overview
        production_countries: [
          { iso_3166_1: 'JP', name: 'Japan' },
          { iso_3166_1: 'US', name: 'United States' },
        ],
        original_language: 'ja',
      };

      const result = TmdbMapper.toDomain(movieWithOrigin, MediaType.MOVIE);

      expect(result).not.toBeNull();
      expect(result?.originCountries).toEqual(['JP', 'US']);
      expect(result?.originalLanguage).toBe('ja');
    });

    it('should map originCountries from production_countries for movies', () => {
      const movieWithCountries = {
        ...mockMovie,
        production_countries: [
          { iso_3166_1: 'US', name: 'United States' },
          { iso_3166_1: 'GB', name: 'United Kingdom' },
        ],
      };

      const result = TmdbMapper.toDomain(movieWithCountries, MediaType.MOVIE);

      expect(result?.originCountries).toEqual(['US', 'GB']);
    });

    it('should map originCountries from origin_country for shows', () => {
      const showWithCountries = {
        ...mockShow,
        origin_country: ['KR', 'JP'],
      };

      const result = TmdbMapper.toDomain(showWithCountries, MediaType.SHOW);

      expect(result?.originCountries).toEqual(['KR', 'JP']);
    });

    it('should map originalLanguage correctly', () => {
      const movieJapanese = {
        ...mockMovie,
        original_language: 'ja',
      };

      const result = TmdbMapper.toDomain(movieJapanese, MediaType.MOVIE);

      expect(result?.originalLanguage).toBe('ja');
    });

    it('should generate slugs correctly', () => {
      const movieWithSpecialChars = { ...mockMovie, title: 'The Fast & The Furious: Tokyo Drift' };
      const result = TmdbMapper.toDomain(movieWithSpecialChars, MediaType.MOVIE);

      expect(result?.slug).toBe('the-fast-and-the-furious-tokyo-drift');
    });

    it('should only extract UA and US watch providers, ignoring other regions', () => {
      const movieWithManyRegions = {
        ...mockMovie,
        'watch/providers': {
          results: {
            AR: {
              flatrate: [{ provider_id: 1, provider_name: 'AR Provider', logo_path: '/ar.jpg' }],
            },
            DE: {
              flatrate: [{ provider_id: 2, provider_name: 'DE Provider', logo_path: '/de.jpg' }],
            },
            [DEFAULT_REGION]: {
              flatrate: [{ provider_id: 3, provider_name: 'UA Provider', logo_path: '/ua.jpg' }],
            },
            US: { rent: [{ provider_id: 4, provider_name: 'US Provider', logo_path: '/us.jpg' }] },
            GB: { buy: [{ provider_id: 5, provider_name: 'GB Provider', logo_path: '/gb.jpg' }] },
          },
        },
      };

      const result = TmdbMapper.toDomain(movieWithManyRegions, MediaType.MOVIE);

      expect(result?.watchProvidersRaw).toBeDefined();
      expect(Object.keys(result?.watchProvidersRaw ?? {})).toEqual([DEFAULT_REGION, 'US']);
      expect(result?.watchProvidersRaw?.[DEFAULT_REGION]?.flatrate?.[0].name).toBe('UA Provider');
      expect(result?.watchProvidersRaw?.['US']?.rent?.[0].name).toBe('US Provider');
      expect(result?.watchProvidersRaw?.['AR']).toBeUndefined();
      expect(result?.watchProvidersRaw?.['DE']).toBeUndefined();
      expect(result?.watchProvidersRaw?.['GB']).toBeUndefined();
    });

    it('should leave watchProvidersRaw undefined when TMDB returns no watch/providers data', () => {
      const { 'watch/providers': _providers, ...movieWithoutProviders } = mockMovie;

      const result = TmdbMapper.toDomain(movieWithoutProviders, MediaType.MOVIE);

      expect(result?.watchProvidersRaw).toBeUndefined();
    });

    it('should return an empty object when TMDB answers without UA or US watch providers', () => {
      const movieWithOtherRegionsOnly = {
        ...mockMovie,
        'watch/providers': {
          results: {
            AR: {
              flatrate: [{ provider_id: 1, provider_name: 'AR Provider', logo_path: '/ar.jpg' }],
            },
            DE: {
              flatrate: [{ provider_id: 2, provider_name: 'DE Provider', logo_path: '/de.jpg' }],
            },
          },
        },
      };

      const result = TmdbMapper.toDomain(movieWithOtherRegionsOnly, MediaType.MOVIE);

      expect(result?.watchProvidersRaw).toEqual({});
    });

    it('should return an empty object when TMDB answers with empty watch provider results', () => {
      const movieWithEmptyResults = {
        ...mockMovie,
        'watch/providers': { results: {} },
      };

      const result = TmdbMapper.toDomain(movieWithEmptyResults, MediaType.MOVIE);

      expect(result?.watchProvidersRaw).toEqual({});
    });

    it('should handle missing release dates gracefully', () => {
      const movieNoDates = { ...mockMovie, release_dates: { results: [] } };
      const result = TmdbMapper.toDomain(movieNoDates, MediaType.MOVIE);

      expect(result?.details?.theatricalReleaseDate).toBeNull();
      expect(result?.details?.digitalReleaseDate).toBeNull();
    });

    it('should fallback to any release type if specific type not found', () => {
      const movieOnlyPhysical = {
        ...mockMovie,
        release_dates: {
          results: [
            { iso_3166_1: 'US', release_dates: [{ type: 5, release_date: '2000-05-05' }] }, // Physical only
          ],
        },
      };

      // Mapper logic: if theatrical (3) not found, it does NOT fallback to physical (5).
      // But let's check logic. Code: const anyTheatrical = allReleases.find(r => r.type === 3);
      // So it strictly looks for type 3.

      const result = TmdbMapper.toDomain(movieOnlyPhysical, MediaType.MOVIE);
      expect(result?.details?.theatricalReleaseDate).toBeNull();
    });

    it('should fallback to other countries for release dates if primary regions missing', () => {
      const movieOtherRegions = {
        ...mockMovie,
        release_dates: {
          results: [
            {
              iso_3166_1: 'FR',
              release_dates: [
                { type: 3, release_date: '2001-01-01' }, // Theatrical
                { type: 4, release_date: '2001-02-01' }, // Digital
              ],
            },
          ],
        },
      };

      const result = TmdbMapper.toDomain(movieOtherRegions, MediaType.MOVIE);
      expect(result?.details?.theatricalReleaseDate).toEqual(new Date('2001-01-01'));
      expect(result?.details?.digitalReleaseDate).toEqual(new Date('2001-02-01'));
    });

    it('should extract credits for movies correctly', () => {
      const movieWithCredits = {
        ...mockMovie,
        credits: {
          cast: [
            {
              id: 1,
              name: 'Brad Pitt',
              character: 'Tyler Durden',
              profile_path: '/brad.jpg',
              order: 0,
            },
            {
              id: 2,
              name: 'Edward Norton',
              character: 'The Narrator',
              profile_path: '/edward.jpg',
              order: 1,
            },
          ],
          crew: [
            {
              id: 3,
              name: 'David Fincher',
              job: 'Director',
              department: 'Directing',
              profile_path: '/david.jpg',
            },
            {
              id: 4,
              name: 'Jim Uhls',
              job: 'Screenplay',
              department: 'Writing',
              profile_path: null,
            },
          ],
        },
      };

      const result = TmdbMapper.toDomain(movieWithCredits, MediaType.MOVIE);

      expect(result?.credits.cast).toHaveLength(2);
      expect(result?.credits.cast[0]).toEqual({
        tmdbId: 1,
        name: 'Brad Pitt',
        character: 'Tyler Durden',
        profilePath: '/brad.jpg',
        order: 0,
      });

      expect(result?.credits.crew).toHaveLength(2);
      expect(result?.credits.crew[0]).toEqual({
        tmdbId: 3,
        name: 'David Fincher',
        job: 'Director',
        department: 'Directing',
        profilePath: '/david.jpg',
      });
      expect(result?.credits.crew[1]).toEqual({
        tmdbId: 4,
        name: 'Jim Uhls',
        job: 'Screenplay',
        department: 'Writing',
        profilePath: null,
      });
    });

    it('should keep writing jobs for movies and ignore other crew jobs', () => {
      const crewMember = (id: number, name: string, job: string, department: string) => ({
        id,
        name,
        job,
        department,
        profile_path: null,
      });
      const movie = {
        ...mockMovie,
        credits: {
          cast: [],
          crew: [
            crewMember(1, 'Dir', 'Director', 'Directing'),
            crewMember(2, 'Prod', 'Producer', 'Production'),
            crewMember(3, 'Screen', 'Screenplay', 'Writing'),
            crewMember(4, 'Wri', 'Writer', 'Writing'),
            crewMember(5, 'Sto', 'Story', 'Writing'),
            crewMember(6, 'Nov', 'Novel', 'Writing'),
            crewMember(7, 'Tele', 'Teleplay', 'Writing'),
            crewMember(8, 'Edit', 'Editor', 'Editing'),
          ],
        },
      };

      const result = TmdbMapper.toDomain(movie, MediaType.MOVIE);

      expect(result?.credits.crew.map((c) => c.job)).toEqual([
        'Director',
        'Screenplay',
        'Writer',
        'Story',
        'Novel',
        'Teleplay',
      ]);
    });

    it('should keep one entry per person and job when a director also writes', () => {
      const movie = {
        ...mockMovie,
        credits: {
          cast: [],
          crew: [
            { id: 1, name: 'Auteur', job: 'Director', department: 'Directing', profile_path: null },
            { id: 1, name: 'Auteur', job: 'Screenplay', department: 'Writing', profile_path: null },
            { id: 1, name: 'Auteur', job: 'Screenplay', department: 'Writing', profile_path: null },
          ],
        },
      };

      const result = TmdbMapper.toDomain(movie, MediaType.MOVIE);

      expect(result?.credits.crew.map((c) => `${c.tmdbId}:${c.job}`)).toEqual([
        '1:Director',
        '1:Screenplay',
      ]);
    });

    it('should cap writing credits for movies at 6 and keep all directors', () => {
      const writers = Array.from({ length: 10 }, (_, i) => ({
        id: 100 + i,
        name: `Writer ${i}`,
        job: 'Writer',
        department: 'Writing',
        profile_path: null,
      }));
      const movie = {
        ...mockMovie,
        credits: {
          cast: [],
          crew: [
            { id: 1, name: 'D1', job: 'Director', department: 'Directing', profile_path: null },
            { id: 2, name: 'D2', job: 'Director', department: 'Directing', profile_path: null },
            ...writers,
          ],
        },
      };

      const result = TmdbMapper.toDomain(movie, MediaType.MOVIE);

      expect(result?.credits.crew.filter((c) => c.job === 'Director')).toHaveLength(2);
      expect(result?.credits.crew.filter((c) => c.job === 'Writer')).toHaveLength(6);
    });

    it('should add the most active writers of a show after its creators', () => {
      const person = (
        id: number,
        total: number,
        jobs: Array<{ job: string; episode_count: number }>,
        department = 'Writing',
      ) => ({
        id,
        name: `Person ${id}`,
        department,
        profile_path: null,
        total_episode_count: total,
        jobs,
      });
      const show = {
        ...mockShow,
        created_by: [{ id: 20, name: 'Vince Gilligan', profile_path: null }],
        aggregate_credits: {
          cast: [],
          crew: [
            person(30, 3, [{ job: 'Writer', episode_count: 3 }]),
            person(31, 12, [
              { job: 'Story', episode_count: 2 },
              { job: 'Teleplay', episode_count: 10 },
            ]),
            person(32, 50, [{ job: 'Editor', episode_count: 50 }], 'Editing'),
          ],
        },
      } as unknown as TmdbShowResponse;

      const result = TmdbMapper.toDomain(show, MediaType.SHOW);

      expect(result?.credits.crew).toEqual([
        {
          tmdbId: 20,
          name: 'Vince Gilligan',
          job: 'Creator',
          department: 'Writing',
          profilePath: null,
        },
        {
          tmdbId: 31,
          name: 'Person 31',
          job: 'Teleplay',
          department: 'Writing',
          profilePath: null,
        },
        { tmdbId: 30, name: 'Person 30', job: 'Writer', department: 'Writing', profilePath: null },
      ]);
    });

    it('should rank show writers by writing episodes, not total episodes', () => {
      const show = {
        ...mockShow,
        aggregate_credits: {
          cast: [],
          crew: [
            {
              id: 1,
              name: 'Producer Writer',
              department: 'Production',
              profile_path: null,
              total_episode_count: 100,
              jobs: [
                { job: 'Producer', episode_count: 97 },
                { job: 'Writer', episode_count: 3 },
              ],
            },
            {
              id: 2,
              name: 'Staff Writer',
              department: 'Writing',
              profile_path: null,
              total_episode_count: 10,
              jobs: [{ job: 'Writer', episode_count: 10 }],
            },
          ],
        },
      } as unknown as TmdbShowResponse;

      const result = TmdbMapper.toDomain(show, MediaType.SHOW);

      expect(result?.credits.crew.map((c) => c.tmdbId)).toEqual([2, 1]);
    });

    it('should cap show writers at 6', () => {
      const crew = Array.from({ length: 12 }, (_, i) => ({
        id: 200 + i,
        name: `W${i}`,
        department: 'Writing',
        profile_path: null,
        total_episode_count: i + 1,
        jobs: [{ job: 'Writer', episode_count: i + 1 }],
      }));
      const show = {
        ...mockShow,
        aggregate_credits: { cast: [], crew },
      } as unknown as TmdbShowResponse;

      const result = TmdbMapper.toDomain(show, MediaType.SHOW);

      expect(result?.credits.crew).toHaveLength(6);
      expect(result?.credits.crew[0].tmdbId).toBe(211);
    });

    it('should extract credits for shows correctly (aggregate_credits + created_by)', () => {
      const showWithCredits = {
        ...mockShow,
        aggregate_credits: {
          cast: [
            {
              id: 10,
              name: 'Bryan Cranston',
              roles: [{ character: 'Walter White' }],
              profile_path: '/bryan.jpg',
              order: 0,
            },
            {
              id: 11,
              name: 'Aaron Paul',
              roles: [{ character: 'Jesse Pinkman' }],
              profile_path: '/aaron.jpg',
              order: 1,
            },
          ],
        },
        created_by: [{ id: 20, name: 'Vince Gilligan', profile_path: '/vince.jpg' }],
      };

      const result = TmdbMapper.toDomain(showWithCredits, MediaType.SHOW);

      expect(result?.credits.cast).toHaveLength(2);
      expect(result?.credits.cast[0]).toEqual({
        tmdbId: 10,
        name: 'Bryan Cranston',
        character: 'Walter White',
        profilePath: '/bryan.jpg',
        order: 0,
      });

      expect(result?.credits.crew).toHaveLength(1);
      expect(result?.credits.crew[0]).toEqual({
        tmdbId: 20,
        name: 'Vince Gilligan',
        job: 'Creator',
        department: 'Writing',
        profilePath: '/vince.jpg',
      });
    });

    it('should limit cast to 10 members', () => {
      const cast = Array.from({ length: 15 }, (_, i) => ({
        id: i,
        name: `Actor ${i}`,
        character: `Character ${i}`,
        profile_path: null,
        order: i,
      }));

      const movieWithManyCast = {
        ...mockMovie,
        credits: { cast, crew: [] },
      };

      const result = TmdbMapper.toDomain(movieWithManyCast, MediaType.MOVIE);

      expect(result?.credits.cast).toHaveLength(10);
      expect(result?.credits.cast[0].name).toBe('Actor 0');
      expect(result?.credits.cast[9].name).toBe('Actor 9');
    });

    it('should sort videos correctly (UK > Official > Date)', () => {
      const movieWithVideos = {
        ...mockMovie,
        videos: {
          results: [
            {
              key: '1',
              name: 'Old Official EN',
              site: 'YouTube',
              type: 'Trailer',
              official: true,
              iso_639_1: 'en',
              iso_3166_1: 'US',
              published_at: '2020-01-01',
            },
            {
              key: '2',
              name: 'New Unofficial EN',
              site: 'YouTube',
              type: 'Trailer',
              official: false,
              iso_639_1: 'en',
              iso_3166_1: 'US',
              published_at: '2022-01-01',
            },
            {
              key: '3',
              name: 'UK Trailer',
              site: 'YouTube',
              type: 'Trailer',
              official: false,
              iso_639_1: 'uk',
              iso_3166_1: 'UA',
              published_at: '2021-01-01',
            },
            {
              key: '4',
              name: 'New Official EN',
              site: 'YouTube',
              type: 'Trailer',
              official: true,
              iso_639_1: 'en',
              iso_3166_1: 'US',
              published_at: '2023-01-01',
            },
            {
              key: '5',
              name: 'Official UK Trailer',
              site: 'YouTube',
              type: 'Trailer',
              official: true,
              iso_639_1: 'uk',
              iso_3166_1: 'UA',
              published_at: '2021-06-01',
            },
          ],
        },
      };

      const result = TmdbMapper.toDomain(movieWithVideos, MediaType.MOVIE);

      expect(result?.videos).toHaveLength(3);
      // 1. Official UK (key 5)
      expect(result?.videos?.[0].key).toBe('5');
      expect(result?.videos?.[0].language).toBe(VideoLanguageEnum.UK);
      // 2. Unofficial UK (key 3)
      expect(result?.videos?.[1].key).toBe('3');
      expect(result?.videos?.[1].language).toBe(VideoLanguageEnum.UK);
      // 3. Newest Official EN (key 4) - Note: Old Official EN (key 1) is older, Unofficial EN (key 2) is unofficial
      expect(result?.videos?.[2].key).toBe('4');
      expect(result?.videos?.[2].language).toBe(VideoLanguageEnum.EN);
    });

    it('should sort videos: Trailer > Teaser (when not UK)', () => {
      const movieWithTypes = {
        ...mockMovie,
        videos: {
          results: [
            {
              key: '1',
              name: 'Teaser',
              site: 'YouTube',
              type: 'Teaser',
              official: true,
              iso_639_1: 'en',
              iso_3166_1: 'US',
              published_at: '2023-01-01',
            },
            {
              key: '2',
              name: 'Trailer',
              site: 'YouTube',
              type: 'Trailer',
              official: true,
              iso_639_1: 'en',
              iso_3166_1: 'US',
              published_at: '2023-01-01',
            },
          ],
        },
      };

      const result = TmdbMapper.toDomain(movieWithTypes, MediaType.MOVIE);
      // Expect Trailer (key 2) first
      expect(result?.videos?.[0].key).toBe('2');
      expect(result?.videos?.[0].type).toBe('Trailer');
      expect(result?.videos?.[1].key).toBe('1');
    });
  });

  describe('fullCredits', () => {
    it('keeps the whole movie cast in billing order and every crew job', () => {
      const cast = Array.from({ length: 15 }, (_, i) => ({
        id: 100 + i,
        name: `Актор ${i}`,
        original_name: `Actor ${i}`,
        character: i === 3 ? '  ' : `Character ${i}`,
        profile_path: i % 2 === 0 ? `/p${i}.jpg` : null,
        order: 14 - i,
      }));
      const crew = [
        {
          id: 3,
          name: 'Девід Фінчер',
          original_name: 'David Fincher',
          job: 'Director',
          department: 'Directing',
          profile_path: null,
        },
        {
          id: 3,
          name: 'Девід Фінчер',
          original_name: 'David Fincher',
          job: 'Producer',
          department: 'Production',
          profile_path: null,
        },
        { id: 7, name: 'Key Grip', job: ' ', department: 'Crew', profile_path: null },
      ];

      const result = TmdbMapper.toDomain(
        { ...mockMovie, credits: { cast, crew } },
        MediaType.MOVIE,
      );

      expect(result?.fullCredits?.cast).toHaveLength(15);
      expect(result?.fullCredits?.cast?.[0]).toEqual({
        personTmdbId: 114,
        name: 'Актор 14',
        originalName: 'Actor 14',
        profilePath: '/p14.jpg',
        characters: ['Character 14'],
        billingOrder: 0,
        episodeCount: null,
      });
      expect(result?.fullCredits?.cast?.find((c) => c.personTmdbId === 103)?.characters).toEqual(
        [],
      );
      expect(result?.fullCredits?.crew).toEqual([
        {
          personTmdbId: 3,
          name: 'Девід Фінчер',
          originalName: 'David Fincher',
          profilePath: null,
          department: 'Directing',
          job: 'Director',
          episodeCount: null,
        },
        {
          personTmdbId: 3,
          name: 'Девід Фінчер',
          originalName: 'David Fincher',
          profilePath: null,
          department: 'Production',
          job: 'Producer',
          episodeCount: null,
        },
      ]);
      expect(result?.credits.cast).toHaveLength(10);
    });

    it('reports an unknown kind as null so stored credits are kept', () => {
      const noCredits = TmdbMapper.toDomain(mockMovie, MediaType.MOVIE);
      const emptyCast = TmdbMapper.toDomain(
        {
          ...mockMovie,
          credits: { cast: [], crew: [{ id: 3, name: 'D', job: 'Director', profile_path: null }] },
        },
        MediaType.MOVIE,
      );
      const noAggregate = TmdbMapper.toDomain(
        { ...mockShow, created_by: [{ id: 20, name: 'Vince Gilligan', profile_path: null }] },
        MediaType.SHOW,
      );

      expect(noCredits?.fullCredits).toEqual({ cast: null, crew: null });
      expect(emptyCast?.fullCredits?.cast).toBeNull();
      expect(emptyCast?.fullCredits?.crew).toHaveLength(1);
      expect(noAggregate?.fullCredits).toEqual({ cast: null, crew: null });
    });

    it('maps show roles by episode count, creators first and one crew row per job', () => {
      const showWithCredits = {
        ...mockShow,
        created_by: [{ id: 20, name: 'Вінс Ґілліґан', profile_path: '/vince.jpg' }],
        aggregate_credits: {
          cast: [
            {
              id: 10,
              name: 'Браян Кренстон',
              original_name: 'Bryan Cranston',
              roles: [
                { character: 'Heisenberg', episode_count: 3 },
                { character: 'Walter White', episode_count: 62 },
                { character: 'Walter White', episode_count: 1 },
              ],
              total_episode_count: 62,
              profile_path: '/bryan.jpg',
              order: 0,
            },
            { id: 0, name: 'Broken', roles: [], profile_path: null, order: 1 },
          ],
          crew: [
            {
              id: 20,
              name: 'Вінс Ґілліґан',
              original_name: 'Vince Gilligan',
              department: 'Writing',
              profile_path: '/vince.jpg',
              jobs: [
                { job: 'Writer', episode_count: 13 },
                { job: 'Executive Producer', episode_count: 62 },
              ],
            },
          ],
        },
      } as unknown as TmdbShowResponse;

      const result = TmdbMapper.toDomain(showWithCredits, MediaType.SHOW);

      expect(result?.fullCredits?.cast).toEqual([
        {
          personTmdbId: 10,
          name: 'Браян Кренстон',
          originalName: 'Bryan Cranston',
          profilePath: '/bryan.jpg',
          characters: ['Walter White', 'Heisenberg'],
          billingOrder: 0,
          episodeCount: 62,
        },
      ]);
      expect(
        result?.fullCredits?.crew?.map((c) => [
          c.personTmdbId,
          c.job,
          c.department,
          c.episodeCount,
        ]),
      ).toEqual([
        [20, 'Creator', 'Writing', null],
        [20, 'Writer', 'Writing', 13],
        [20, 'Executive Producer', 'Writing', 62],
      ]);
    });
  });
});

describe('englishTitleFromTranslations', () => {
  const translation = (iso_639_1: string, iso_3166_1: string, name?: string, title?: string) => ({
    iso_639_1,
    iso_3166_1,
    data: { name, title },
  });

  it('prefers the US English show name', () => {
    expect(
      englishTitleFromTranslations({
        translations: [
          translation('uk', 'UA', 'Магічна битва'),
          translation('en', 'GB', 'Sorcery Fight'),
          translation('en', 'US', ' Jujutsu Kaisen '),
        ],
      }),
    ).toBe('Jujutsu Kaisen');
  });

  it('falls back to another English region and reads movie titles', () => {
    expect(
      englishTitleFromTranslations({
        translations: [
          translation('en', 'US', undefined, ''),
          translation('en', 'GB', undefined, 'Your Name.'),
        ],
      }),
    ).toBe('Your Name.');
  });

  it('returns nothing without an English translation', () => {
    expect(
      englishTitleFromTranslations({ translations: [translation('ja', 'JP', '呪術廻戦')] }),
    ).toBeNull();
    expect(englishTitleFromTranslations(undefined)).toBeNull();
  });
});

describe('englishTitleFromTranslations properties', () => {
  const translation = fc.record({
    iso_639_1: fc.constantFrom('en', 'uk', 'ja', 'ko'),
    iso_3166_1: fc.constantFrom('US', 'GB', 'UA', 'JP'),
    data: fc.record({
      name: fc.option(fc.string({ maxLength: 12 }), { nil: undefined }),
      title: fc.option(fc.string({ maxLength: 12 }), { nil: undefined }),
    }),
  });

  it('returns a trimmed, non-empty English name, preferring US English', () => {
    fc.assert(
      fc.property(fc.array(translation, { maxLength: 8 }), (translations) => {
        const result = englishTitleFromTranslations({ translations });
        const names = (entries: typeof translations) =>
          entries
            .filter(({ iso_639_1 }) => iso_639_1 === 'en')
            .map(({ data }) => (data.title ?? data.name)?.trim())
            .filter((name): name is string => !!name);
        const us = names(translations.filter(({ iso_3166_1 }) => iso_3166_1 === 'US'));
        const expected = [...us, ...names(translations), null][0];

        expect(result).toBe(expected);
      }),
    );
  });
});
