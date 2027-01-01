import { Test, TestingModule } from '@nestjs/testing';
import { CatalogMoviesController } from './catalog.movies.controller';
import { MOVIE_REPOSITORY } from '@/modules/catalog/domain/repositories/movie.repository.interface';
import { CatalogUserStateEnricher } from '@/modules/catalog/application/services/catalog-userstate-enricher.service';
import { MovieDetailsService } from '@/modules/catalog/application/services/movie-details.service';
import { UpcomingMoviesService } from '@/modules/catalog/application/services/upcoming-movies.service';
import { TitleCreditsService } from '@/modules/catalog/application/services/title-credits.service';
import { TitleStillsService } from '@/modules/catalog/application/services/title-stills.service';
import { MediaType } from '@/common/enums/media-type.enum';
import { NotFoundException } from '@nestjs/common';
import { CardEnrichmentService } from '@/modules/shared/cards/application/card-enrichment.service';
import { CARD_LIST_CONTEXT } from '@/modules/shared/cards';

describe('CatalogMoviesController', () => {
  let controller: CatalogMoviesController;
  let movieRepository: any;
  let userStateEnricher: any;
  let cards: any;
  let movieDetailsService: any;
  let upcomingMoviesService: { findUpcoming: jest.Mock };
  let titleStillsService: { getStills: jest.Mock };
  let titleCreditsService: { getMovieCast: jest.Mock; getCrew: jest.Mock };

  beforeEach(async () => {
    const mockMovieRepository = {
      findNowPlaying: jest
        .fn()
        .mockResolvedValue([
          { id: 1, title: 'Movie', stats: { popularityScore: 80 }, type: 'movie' },
        ]),
      findNewReleases: jest.fn().mockResolvedValue([{ id: 2, title: 'New Movie', type: 'movie' }]),
      findNewOnDigital: jest
        .fn()
        .mockResolvedValue([{ id: 3, title: 'Digital Movie', type: 'movie' }]),
      findTrending: jest
        .fn()
        .mockResolvedValue([{ id: 'tm-1', title: 'Trending Movie', type: 'movie' }]),
      findBySlug: jest.fn(),
    };

    const mockCards = {
      enrichCatalogItems: jest.fn((items: any[]) => items),
    };

    const mockUserStateEnricher = {
      enrichItemList: jest.fn(async (_userId: string | null, items: any[]) =>
        items.map((i) => ({ ...i, userState: null })),
      ),
      enrichOne: jest.fn(async (_userId: string | null, item: any) => ({
        ...item,
        userState: null,
      })),
    };

    const mockMovieDetailsService = {
      getBySlug: jest.fn(),
    };

    upcomingMoviesService = {
      findUpcoming: jest
        .fn()
        .mockResolvedValue(
          Object.assign([{ id: 'up-1', title: 'Soon', releaseDateKind: 'digital' }], { total: 4 }),
        ),
    };

    titleStillsService = { getStills: jest.fn() };
    titleCreditsService = {
      getMovieCast: jest.fn(),
      getCrew: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogMoviesController],
      providers: [
        { provide: MOVIE_REPOSITORY, useValue: mockMovieRepository },
        { provide: CatalogUserStateEnricher, useValue: mockUserStateEnricher },
        { provide: CardEnrichmentService, useValue: mockCards },
        { provide: MovieDetailsService, useValue: mockMovieDetailsService },
        { provide: UpcomingMoviesService, useValue: upcomingMoviesService },
        { provide: TitleCreditsService, useValue: titleCreditsService },
        { provide: TitleStillsService, useValue: titleStillsService },
      ],
    }).compile();

    controller = module.get<CatalogMoviesController>(CatalogMoviesController);
    movieRepository = module.get(MOVIE_REPOSITORY);
    userStateEnricher = module.get(CatalogUserStateEnricher);
    cards = module.get(CardEnrichmentService);
    movieDetailsService = module.get(MovieDetailsService);
  });

  describe('getTrendingMovies', () => {
    it('returns trending movies with meta', async () => {
      const result = await controller.getTrendingMovies({ limit: 10, offset: 0 } as any, null);

      expect(movieRepository.findTrending).toHaveBeenCalledWith({ limit: 10, offset: 0 });
      expect(result.meta).toEqual({ count: 1, total: 1, limit: 10, offset: 0, hasMore: false });
    });
  });

  describe('getUpcoming', () => {
    it('passes the window and page to the service and enriches the result', async () => {
      const query = { limit: 1, offset: 0, days: 30 };

      const result = await controller.getUpcoming(query, { id: 'user-1' });

      expect(upcomingMoviesService.findUpcoming).toHaveBeenCalledWith(query);
      expect(userStateEnricher.enrichItemList).toHaveBeenCalledWith('user-1', expect.any(Array));
      expect(cards.enrichCatalogItems).toHaveBeenCalledWith(expect.any(Array), {
        context: CARD_LIST_CONTEXT.DEFAULT,
      });
      expect(result.data[0]).toMatchObject({ id: 'up-1', releaseDateKind: 'digital' });
      expect(result.meta).toEqual({ count: 1, total: 4, limit: 1, offset: 0, hasMore: true });
    });
  });

  describe('getNowPlaying', () => {
    it('applies pagination defaults and enriches result', async () => {
      const result = await controller.getNowPlaying({} as any);

      expect(movieRepository.findNowPlaying).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 20, offset: 0 }),
      );
      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({ count: 1, total: 1, limit: 20, offset: 0, hasMore: false });
      expect(userStateEnricher.enrichItemList).toHaveBeenCalled();
      expect(cards.enrichCatalogItems).toHaveBeenCalledWith(result.data, {
        context: CARD_LIST_CONTEXT.IN_THEATERS_LIST,
      });
    });
  });

  describe('getNewReleases', () => {
    it('passes parameters to repo', async () => {
      await controller.getNewReleases({ limit: 15, offset: 0, daysBack: 60 } as any);
      expect(movieRepository.findNewReleases).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 15, offset: 0, daysBack: 60 }),
      );
    });
  });

  describe('getNewOnDigital', () => {
    it('applies default daysBack and pagination', async () => {
      await controller.getNewOnDigital({ limit: 25 } as any);
      expect(movieRepository.findNewOnDigital).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 25, daysBack: 14 }),
      );
    });
  });

  describe('getMovieBySlug', () => {
    it('returns details with card when found', async () => {
      const mockResult = {
        id: '1',
        title: 'Matrix',
        slug: 'the-matrix',
        releaseDate: null,
        userState: null,
        card: { badgeKey: null },
        releaseStatus: 'released',
        verdict: { type: 'general', hintKey: 'test', messageKey: 'test' },
        externalRatings: {
          imdb: null,
          tmdb: null,
          trakt: null,
          metacritic: null,
          rottenTomatoes: null,
        },
      };
      movieDetailsService.getBySlug.mockResolvedValue(mockResult);

      const result = await controller.getMovieBySlug('the-matrix');

      expect(movieDetailsService.getBySlug).toHaveBeenCalledWith('the-matrix', undefined);
      expect(result.id).toBe('1');
      expect(result.userState).toBeNull();
      expect(result.card).toBeDefined();
      expect(result.card?.badgeKey).toBeNull();
    });

    it('throws NotFoundException when not found', async () => {
      movieDetailsService.getBySlug.mockRejectedValue(
        new NotFoundException('Movie with slug "unknown" not found'),
      );
      await expect(controller.getMovieBySlug('unknown')).rejects.toThrow(NotFoundException);
    });

    it('returns verdict computed from movie data', async () => {
      const mockResult = {
        id: '1',
        title: 'Good Movie',
        slug: 'good-movie',
        releaseDate: new Date('2024-01-01'),
        theatricalReleaseDate: new Date('2024-01-01'),
        digitalReleaseDate: new Date('2024-06-01'),
        userState: null,
        card: { badgeKey: null },
        releaseStatus: 'released',
        stats: {
          ratingoScore: 75,
          qualityScore: 70,
          popularityScore: 60,
        },
        externalRatings: {
          imdb: { rating: 7.5, voteCount: 5000 },
          tmdb: null,
          trakt: null,
          metacritic: null,
          rottenTomatoes: null,
        },
        verdict: { type: 'quality', hintKey: 'highRatingo', messageKey: 'highRatingo' },
      };
      movieDetailsService.getBySlug.mockResolvedValue(mockResult);

      const result = await controller.getMovieBySlug('good-movie');

      expect(result.verdict).toBeDefined();
      expect(result.verdict.type).toBeDefined();
      expect(result.verdict.hintKey).toBeDefined();
      expect(['warning', 'release', 'quality', 'popularity', 'general']).toContain(
        result.verdict.type,
      );
    });

    it('returns warning verdict for low-rated movie with confident votes', async () => {
      const mockResult = {
        id: '1',
        title: 'Bad Movie',
        slug: 'bad-movie',
        releaseDate: new Date('2024-01-01'),
        userState: null,
        card: { badgeKey: null },
        releaseStatus: 'released',
        stats: {
          ratingoScore: 35,
          qualityScore: 30,
          popularityScore: 20,
        },
        externalRatings: {
          imdb: { rating: 4.5, voteCount: 500 },
          tmdb: null,
          trakt: null,
          metacritic: null,
          rottenTomatoes: null,
        },
        verdict: { type: 'warning', hintKey: 'poorRatings', messageKey: 'poorRatings' },
      };
      movieDetailsService.getBySlug.mockResolvedValue(mockResult);

      const result = await controller.getMovieBySlug('bad-movie');

      expect(result.verdict.type).toBe('warning');
      expect(result.verdict.messageKey).toBe('poorRatings');
    });

    it('returns releaseStatus computed from dates', async () => {
      const now = new Date();
      const futureDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const mockResult = {
        id: '1',
        title: 'Upcoming Movie',
        slug: 'upcoming-movie',
        releaseDate: futureDate,
        theatricalReleaseDate: futureDate,
        digitalReleaseDate: null,
        userState: null,
        card: { badgeKey: null },
        releaseStatus: 'upcoming',
        stats: { ratingoScore: null },
        externalRatings: {
          imdb: null,
          tmdb: null,
          trakt: null,
          metacritic: null,
          rottenTomatoes: null,
        },
        verdict: { type: 'release', hintKey: 'upcoming', messageKey: 'upcoming' },
      };
      movieDetailsService.getBySlug.mockResolvedValue(mockResult);

      const result = await controller.getMovieBySlug('upcoming-movie');

      expect(result.releaseStatus).toBe('upcoming');
    });
  });

  describe('stills', () => {
    const stills = { total: 1, items: [{ path: '/still.jpg', width: 3840, height: 2160 }] };

    it('returns every still with a public cache header', async () => {
      titleStillsService.getStills.mockResolvedValue(stills);
      const fastifyReply = { header: jest.fn() };

      const result = await controller.getMovieStills('dune', fastifyReply as any);

      expect(titleStillsService.getStills).toHaveBeenCalledWith(MediaType.MOVIE, 'dune');
      expect(result).toEqual(stills);
      expect(fastifyReply.header).toHaveBeenCalledWith(
        'Cache-Control',
        'public, max-age=60, stale-while-revalidate=300',
      );
    });

    it('sends no cache header when the title is missing', async () => {
      titleStillsService.getStills.mockRejectedValue(new Error('missing'));
      const fastifyReply = { header: jest.fn() };

      await expect(controller.getMovieStills('nothing', fastifyReply as any)).rejects.toThrow();
      expect(fastifyReply.header).not.toHaveBeenCalled();
    });
  });

  describe('cast and crew', () => {
    const person = {
      tmdbId: 137427,
      name: 'Дені Вільнев',
      originalName: 'Denis Villeneuve',
      profilePath: '/d.jpg',
    };
    const reply = () => ({ header: jest.fn() });

    it('returns the grouped cast with a public cache header', async () => {
      titleCreditsService.getMovieCast.mockResolvedValue({
        castCount: 1,
        crewCount: 0,
        main: [{ ...person, character: 'Himself', episodeCount: null }],
        other: [],
      });
      const fastifyReply = reply();

      const result = await controller.getMovieCast('dune', fastifyReply as any);

      expect(titleCreditsService.getMovieCast).toHaveBeenCalledWith('dune');
      expect(result.main[0]).toEqual({
        tmdbId: 137427,
        slug: 'deni-vilnev',
        name: 'Дені Вільнев',
        originalName: 'Denis Villeneuve',
        profilePath: '/d.jpg',
        character: 'Himself',
        episodeCount: null,
      });
      expect(fastifyReply.header).toHaveBeenCalledWith(
        'Cache-Control',
        'public, max-age=60, stale-while-revalidate=300',
      );
    });

    it('returns the grouped crew of the movie', async () => {
      titleCreditsService.getCrew.mockResolvedValue({
        castCount: 0,
        crewCount: 1,
        keyPeople: [
          { ...person, profilePath: null, jobs: [{ code: 'director', episodeCount: null }] },
        ],
        producers: [],
        otherDepartments: [],
      });

      const result = await controller.getMovieCrew('dune', reply() as any);

      expect(titleCreditsService.getCrew).toHaveBeenCalledWith(MediaType.MOVIE, 'dune');
      expect(result.keyPeople[0]).toMatchObject({
        slug: 'deni-vilnev',
        profilePath: null,
        jobs: [{ code: 'director', episodeCount: null }],
      });
    });

    it('sends no cache header when the movie is missing', async () => {
      titleCreditsService.getMovieCast.mockRejectedValue(new NotFoundException());
      const fastifyReply = reply();

      await expect(controller.getMovieCast('nope', fastifyReply as any)).rejects.toThrow(
        NotFoundException,
      );
      expect(fastifyReply.header).not.toHaveBeenCalled();
    });
  });
});
