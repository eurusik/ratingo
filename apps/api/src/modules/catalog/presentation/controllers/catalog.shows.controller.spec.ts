import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { CardEnrichmentService } from '@/modules/shared/cards/application/card-enrichment.service';
import { ShowsCalendarService } from '@/modules/catalog/application/services/shows-calendar.service';
import { CatalogUserStateEnricher } from '@/modules/catalog/application/services/catalog-userstate-enricher.service';
import { ShowDetailsService } from '@/modules/catalog/application/services/show-details.service';
import { AnticipatedShowsService } from '@/modules/catalog/application/services/anticipated-shows.service';
import { ShowSyncService } from '@/modules/catalog/application/services/show-sync.service';
import { TitleCreditsService } from '@/modules/catalog/application/services/title-credits.service';
import { TitleStillsService } from '@/modules/catalog/application/services/title-stills.service';
import { MediaType } from '@/common/enums/media-type.enum';
import { ShowNotFoundError } from '@/modules/catalog/domain/errors';
import { SHOW_REPOSITORY } from '@/modules/catalog/domain/repositories/show.repository.interface';

import { CatalogShowsController } from './catalog.shows.controller';

describe('CatalogShowsController', () => {
  let controller: CatalogShowsController;
  let showRepository: any;
  let userStateEnricher: any;
  let showDetailsService: any;
  let showsCalendarService: any;
  let showSyncService: any;
  const titleStillsService = { getStills: jest.fn() };
  const titleCreditsService = { getShowCast: jest.fn(), getCrew: jest.fn() };

  const anticipatedShowsService = { findAnticipated: jest.fn() };

  beforeEach(async () => {
    const mockShowRepository = {
      findTrending: jest
        .fn()
        .mockResolvedValue([{ id: 'trending-1', title: 'Trending Show', type: 'show' }]),
      findPopular: jest
        .fn()
        .mockResolvedValue([{ id: 'popular-1', title: 'Popular Show', type: 'show' }]),
      findNewEpisodes: jest.fn().mockResolvedValue([]),
      findEpisodesByDateRange: jest.fn().mockResolvedValue([
        { airDate: new Date('2024-01-01T10:00:00Z'), title: 'Ep1' },
        { airDate: new Date('2024-01-01T11:00:00Z'), title: 'Ep2' },
        { airDate: new Date('2024-01-02T10:00:00Z'), title: 'Ep3' },
      ]),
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

    const mockShowDetailsService = {
      getBySlug: jest.fn(),
    };

    const mockShowsCalendarService = {
      getWatchingShowsCount: jest.fn().mockResolvedValue(3),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogShowsController],
      providers: [
        { provide: SHOW_REPOSITORY, useValue: mockShowRepository },
        { provide: CatalogUserStateEnricher, useValue: mockUserStateEnricher },
        { provide: CardEnrichmentService, useValue: mockCards },
        { provide: ShowDetailsService, useValue: mockShowDetailsService },
        { provide: ShowsCalendarService, useValue: mockShowsCalendarService },
        {
          provide: ShowSyncService,
          useValue: {
            requestSync: jest
              .fn()
              .mockResolvedValue({ queued: true, lastSyncedAt: null, cooldownExpiresAt: null }),
          },
        },
        { provide: AnticipatedShowsService, useValue: anticipatedShowsService },
        { provide: TitleCreditsService, useValue: titleCreditsService },
        { provide: TitleStillsService, useValue: titleStillsService },
      ],
    }).compile();

    controller = module.get<CatalogShowsController>(CatalogShowsController);
    showRepository = module.get(SHOW_REPOSITORY);
    userStateEnricher = module.get(CatalogUserStateEnricher);
    showDetailsService = module.get(ShowDetailsService);
    showsCalendarService = module.get(ShowsCalendarService);
    showSyncService = module.get(ShowSyncService);
  });

  describe('getTrendingShows', () => {
    it('returns trending shows with meta', async () => {
      const result = await controller.getTrendingShows({ limit: 10, offset: 0 } as any, null);

      expect(showRepository.findTrending).toHaveBeenCalledWith({ limit: 10, offset: 0 });
      expect(result.meta).toEqual({ count: 1, total: 1, limit: 10, offset: 0, hasMore: false });
      expect(userStateEnricher.enrichItemList).toHaveBeenCalled();
    });
  });

  describe('getPopularShows', () => {
    it('returns popular shows with meta', async () => {
      const result = await controller.getPopularShows({ limit: 10, offset: 0 } as any, null);

      expect(showRepository.findPopular).toHaveBeenCalledWith({ limit: 10, offset: 0 });
      expect(result.meta).toEqual({ count: 1, total: 1, limit: 10, offset: 0, hasMore: false });
      expect(userStateEnricher.enrichItemList).toHaveBeenCalled();
    });
  });

  describe('getAnticipated', () => {
    it('wraps the anticipated premieres in data', async () => {
      const shows = [{ mediaItemId: 'm1', slug: 'harry-potter' }];
      anticipatedShowsService.findAnticipated.mockResolvedValue(shows);

      await expect(controller.getAnticipated({ limit: 20 })).resolves.toEqual({ data: shows });
      expect(anticipatedShowsService.findAnticipated).toHaveBeenCalledWith(20);
    });
  });

  describe('getCalendar', () => {
    it('groups episodes by date', async () => {
      const result = await controller.getCalendar('2024-01-01', 7);

      expect(showRepository.findEpisodesByDateRange).toHaveBeenCalled();
      expect(result.days).toHaveLength(2);
      expect(result.days.find((d) => d.date === '2024-01-01')?.episodes).toHaveLength(2);
    });

    it('throws UnauthorizedException for personalized=true without authenticated user', async () => {
      await expect(controller.getCalendar('2024-01-01', 7, 'true', null)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('passes the viewer and personalized filter for personalized=true', async () => {
      await controller.getCalendar('2024-01-01', 7, 'true', { id: 'user-abc' });

      expect(showRepository.findEpisodesByDateRange).toHaveBeenCalledWith(
        expect.any(Date),
        expect.any(Date),
        { viewerId: 'user-abc', personalized: true },
      );
    });

    it('passes the viewer without filtering when personalized is not set', async () => {
      await controller.getCalendar('2024-01-01', 7, undefined, { id: 'user-abc' });

      expect(showRepository.findEpisodesByDateRange).toHaveBeenCalledWith(
        expect.any(Date),
        expect.any(Date),
        { viewerId: 'user-abc', personalized: false },
      );
    });

    it('passes no viewer for anonymous requests', async () => {
      await controller.getCalendar('2024-01-01', 7, undefined, null);

      expect(showRepository.findEpisodesByDateRange).toHaveBeenCalledWith(
        expect.any(Date),
        expect.any(Date),
        {},
      );
    });

    it('returns watchingShowsCount in response for personalized=true', async () => {
      const result = await controller.getCalendar('2024-01-01', 7, 'true', { id: 'user-abc' });

      expect(result.watchingShowsCount).toBe(3);
    });

    it('does not include watchingShowsCount for non-personalized requests', async () => {
      const result = await controller.getCalendar('2024-01-01', 7, undefined, null);

      expect(result.watchingShowsCount).toBeUndefined();
      expect(showsCalendarService.getWatchingShowsCount).not.toHaveBeenCalled();
    });
  });

  describe('getShowBySlug', () => {
    it('returns details with card when found', async () => {
      const mockShowResult = {
        id: '2',
        title: 'Arcane',
        slug: 'arcane',
        releaseDate: null,
        nextAirDate: null,
        externalRatings: {
          imdb: null,
          tmdb: null,
          trakt: null,
          metacritic: null,
          rottenTomatoes: null,
        },
        userState: null,
        card: { badgeKey: null },
        verdict: { type: 'general', messageKey: null, context: null, hintKey: 'decideToWatch' },
        statusHint: null,
      };
      showDetailsService.getBySlug.mockResolvedValue(mockShowResult);

      const result = await controller.getShowBySlug('arcane');

      expect(showDetailsService.getBySlug).toHaveBeenCalledWith('arcane', undefined);
      expect(result.id).toBe('2');
      expect(result.userState).toBeNull();
      expect(result.card).toBeDefined();
      expect(result.card?.badgeKey).toBeNull();
    });

    it('delegates to ShowDetailsService with userId', async () => {
      const mockShowResult = {
        id: '2',
        title: 'Arcane',
        userState: { state: 'watching' },
        card: { badgeKey: null },
        verdict: { type: 'general', messageKey: null, context: null, hintKey: 'decideToWatch' },
        statusHint: null,
      };
      showDetailsService.getBySlug.mockResolvedValue(mockShowResult);

      const result = await controller.getShowBySlug('arcane', { id: 'user-123' });

      expect(showDetailsService.getBySlug).toHaveBeenCalledWith('arcane', 'user-123');
      expect(result.userState).toEqual({ state: 'watching' });
    });

    it('throws ShowNotFoundError when not found', async () => {
      showDetailsService.getBySlug.mockRejectedValue(new ShowNotFoundError('missing'));

      await expect(controller.getShowBySlug('missing')).rejects.toThrow(ShowNotFoundError);
    });
  });

  describe('requestShowSync', () => {
    it('delegates slug to ShowSyncService.requestSync and returns the result', async () => {
      const expectedResult = { queued: true, lastSyncedAt: null, cooldownExpiresAt: null };
      showSyncService.requestSync.mockResolvedValue(expectedResult);

      const result = await controller.requestShowSync('breaking-bad');

      expect(showSyncService.requestSync).toHaveBeenCalledWith('breaking-bad');
      expect(result).toEqual(expectedResult);
    });
  });

  describe('stills', () => {
    const stills = { total: 1, items: [{ path: '/still.jpg', width: 3840, height: 2160 }] };

    it('returns every still with a public cache header', async () => {
      titleStillsService.getStills.mockResolvedValue(stills);
      const fastifyReply = { header: jest.fn() };

      const result = await controller.getShowStills('dune', fastifyReply as any);

      expect(titleStillsService.getStills).toHaveBeenCalledWith(MediaType.SHOW, 'dune');
      expect(result).toEqual(stills);
      expect(fastifyReply.header).toHaveBeenCalledWith(
        'Cache-Control',
        'public, max-age=60, stale-while-revalidate=300',
      );
    });

    it('sends no cache header when the title is missing', async () => {
      titleStillsService.getStills.mockRejectedValue(new Error('missing'));
      const fastifyReply = { header: jest.fn() };

      await expect(controller.getShowStills('nothing', fastifyReply as any)).rejects.toThrow();
      expect(fastifyReply.header).not.toHaveBeenCalled();
    });
  });

  describe('cast and crew', () => {
    const person = {
      tmdbId: 17419,
      name: 'Браян Кренстон',
      originalName: 'Bryan Cranston',
      profilePath: null,
    };

    it('returns the grouped show cast with a public cache header', async () => {
      titleCreditsService.getShowCast.mockResolvedValue({
        castCount: 1,
        crewCount: 0,
        mainByBilling: false,
        main: [{ ...person, character: 'Walter White', episodeCount: 62 }],
        recurring: [],
        guest: [],
      });
      const reply = { header: jest.fn() };

      const result = await controller.getShowCast('breaking-bad', reply as any);

      expect(result).toMatchObject({
        castCount: 1,
        mainByBilling: false,
        main: [
          {
            tmdbId: 17419,
            slug: 'brayan-krenston',
            profilePath: null,
            character: 'Walter White',
            episodeCount: 62,
          },
        ],
      });
      expect(reply.header).toHaveBeenCalledWith('Cache-Control', expect.stringContaining('public'));
    });

    it('reads the crew of the show', async () => {
      titleCreditsService.getCrew.mockResolvedValue({
        castCount: 0,
        crewCount: 0,
        keyPeople: [],
        producers: [],
        otherDepartments: [{ department: 'camera', people: [{ ...person, jobs: [] }] }],
      });

      const result = await controller.getShowCrew('breaking-bad', { header: jest.fn() } as any);

      expect(titleCreditsService.getCrew).toHaveBeenCalledWith(MediaType.SHOW, 'breaking-bad');
      expect(result.otherDepartments[0].people[0].slug).toBe('brayan-krenston');
    });
  });
});
