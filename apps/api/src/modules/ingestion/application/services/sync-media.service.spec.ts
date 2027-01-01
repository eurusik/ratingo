import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { getQueueToken } from '@nestjs/bullmq';
import { CLOCK_PORT } from '@/modules/shared/clock';
import { EpisodeAlignmentService } from './episode-alignment.service';
import { EPISODE_ALIGNMENT_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import { EPISODE_ALIGNMENT_METRICS_PORT } from '@/modules/ingestion/domain/ports/episode-alignment-metrics.port';
import { INGESTION_QUEUE } from '@/modules/ingestion/ingestion.constants';
import { SyncMediaService } from './sync-media.service';
import { EPISODE_ORIGINAL_TITLES_REPOSITORY } from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';
import { EnglishTitleService } from './english-title.service';
import { EpisodeMergeService } from './episode-merge.service';
import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';
import { TvMazeEnrichmentService } from './tvmaze-enrichment.service';
import { TvMazeScheduleService } from './tvmaze-schedule.service';
import { TmdbAdapter } from '@/modules/tmdb/public';
import { TRAKT_RATINGS_PORT, type TraktRatingsPort } from '@/modules/trakt/public';
import {
  AGGREGATED_RATINGS_PORT,
  type AggregatedRatings,
  type AggregatedRatingsPort,
} from '@/modules/ingestion/domain/ports/aggregated-ratings.port';
import { EpisodeScheduleUnavailableError } from '@/modules/ingestion/domain/errors/episode-schedule-unavailable.error';
import { ScoreCalculatorService } from '@/modules/shared/score-calculator';
import { MEDIA_REPOSITORY, TITLE_STILLS_REPOSITORY } from '@/modules/catalog/public';
import { NormalizationService } from '@/modules/provider/public';
import { CATALOG_POLICY_EVALUATOR, EvaluationContext } from '@/modules/catalog-policy/public';
import { MediaType } from '@/common/enums/media-type.enum';
import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { VideoSiteEnum, VideoTypeEnum, VideoLanguageEnum } from '@/common/enums/video.enum';

const NO_AGGREGATED_RATINGS: AggregatedRatings = {
  imdbRating: null,
  imdbVotes: null,
  rottenTomatoes: null,
  metacritic: null,
  metascore: null,
};

describe('SyncMediaService', () => {
  let service: SyncMediaService;
  let tmdbAdapter: jest.Mocked<TmdbAdapter>;
  let traktAdapter: jest.Mocked<TraktRatingsPort>;
  let aggregatedRatings: jest.Mocked<AggregatedRatingsPort>;
  let tvMazeEnrichment: jest.Mocked<TvMazeEnrichmentService>;
  let scoreCalculator: jest.Mocked<ScoreCalculatorService>;
  let normalizationService: jest.Mocked<NormalizationService>;
  let mediaRepository: any;
  let titleStills: { save: jest.Mock };
  let catalogEvaluator: any;
  let alignmentRepository: { find: jest.Mock; findShowId: jest.Mock; save: jest.Mock };

  const mockMedia: any = {
    type: MediaType.MOVIE,
    title: 'Test Movie',
    slug: 'test-movie',
    externalIds: { tmdbId: 550, imdbId: 'tt0137523' },
    popularity: 100,
    rating: 8.5,
    voteCount: 10000,
    releaseDate: new Date('1999-10-15'),
    isAdult: false,
    genres: [],
    credits: { cast: [], crew: [] },
  };

  const mockScores = {
    ratingoScore: 75,
    qualityScore: 80,
    popularityScore: 70,
    freshnessScore: 60,
  };

  beforeEach(async () => {
    const mockTmdbAdapter = {
      getMovie: jest.fn(),
      getShow: jest.fn(),
      getTrending: jest.fn(),
      getSeasonEpisodes: jest.fn().mockResolvedValue([]),
      getSeasonsEpisodes: jest
        .fn()
        .mockResolvedValue({ episodesBySeason: new Map(), failedSeasons: [], listedSeasons: [] }),
    };

    const mockTraktAdapter = {
      getMovieRatingsByTmdbId: jest.fn(),
      getShowRatingsByTmdbId: jest.fn(),
    };

    const mockAggregatedRatings = {
      getAggregatedRatings: jest.fn(),
    };

    const mockTvMazeEnrichment = {
      enrich: jest.fn().mockImplementation((media) => Promise.resolve(media)),
    };

    const mockScoreCalculator = {
      calculate: jest.fn().mockReturnValue(mockScores),
    };

    const mockMediaRepository = {
      upsert: jest.fn(),
      updateIngestionStatus: jest.fn(),
      findByTmdbId: jest.fn().mockResolvedValue({ id: 'media-item-1' }),
      findByIdForScoring: jest.fn().mockResolvedValue(null),
      updateLastSyncedAt: jest.fn().mockResolvedValue(undefined),
    };

    titleStills = { save: jest.fn().mockResolvedValue(undefined) };

    const mockNormalizationService = {
      normalizeWatchProviders: jest.fn().mockResolvedValue({ offersCreated: 0, unmappedCount: 0 }),
    };

    const mockCatalogEvaluator = {
      evaluateOne: jest.fn().mockResolvedValue({ status: 'eligible', reasons: [] }),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    alignmentRepository = {
      find: jest.fn().mockResolvedValue(null),
      findShowId: jest.fn().mockResolvedValue(null),
      save: jest.fn().mockResolvedValue(0),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncMediaService,
        { provide: TmdbAdapter, useValue: mockTmdbAdapter },
        { provide: TRAKT_RATINGS_PORT, useValue: mockTraktAdapter },
        { provide: AGGREGATED_RATINGS_PORT, useValue: mockAggregatedRatings },
        { provide: TvMazeEnrichmentService, useValue: mockTvMazeEnrichment },
        TvMazeScheduleService,
        EpisodeMergeService,
        { provide: EnglishTitleService, useValue: { attach: jest.fn((media) => media) } },
        EpisodeAlignmentService,
        TmdbEpisodeSourcesService,
        { provide: EPISODE_ALIGNMENT_REPOSITORY, useValue: alignmentRepository },
        { provide: EPISODE_ALIGNMENT_METRICS_PORT, useValue: { recordCoverage: jest.fn() } },
        { provide: getQueueToken(INGESTION_QUEUE), useValue: { add: jest.fn() } },
        { provide: ScoreCalculatorService, useValue: mockScoreCalculator },
        { provide: NormalizationService, useValue: mockNormalizationService },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: MEDIA_REPOSITORY, useValue: mockMediaRepository },
        { provide: TITLE_STILLS_REPOSITORY, useValue: titleStills },
        { provide: CLOCK_PORT, useValue: { now: jest.fn().mockReturnValue(new Date()) } },
        { provide: CATALOG_POLICY_EVALUATOR, useValue: mockCatalogEvaluator },
        {
          provide: EPISODE_ORIGINAL_TITLES_REPOSITORY,
          useValue: { findStoredOriginals: jest.fn().mockResolvedValue([]) },
        },
      ],
    }).compile();

    service = module.get<SyncMediaService>(SyncMediaService);
    tmdbAdapter = module.get(TmdbAdapter);
    traktAdapter = module.get(TRAKT_RATINGS_PORT);
    aggregatedRatings = module.get(AGGREGATED_RATINGS_PORT);
    tvMazeEnrichment = module.get(TvMazeEnrichmentService);
    scoreCalculator = module.get(ScoreCalculatorService);
    normalizationService = module.get(NormalizationService);
    mediaRepository = module.get(MEDIA_REPOSITORY);
    catalogEvaluator = module.get(CATALOG_POLICY_EVALUATOR);
  });

  describe('stills', () => {
    const STILL = { path: '/still.jpg', width: 3840, height: 2160 };

    it('should save the stills that came with the title', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia, stills: [STILL] });

      await service.syncMovie(550);

      expect(titleStills.save).toHaveBeenCalledWith(
        { mediaItemId: 'media-item-1', tmdbId: 550, type: MediaType.MOVIE },
        [STILL],
        expect.any(Date),
      );
    });

    it('should save an empty list, so a title without stills counts as checked', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia, stills: [] });

      await service.syncMovie(550);

      expect(titleStills.save).toHaveBeenCalledWith(expect.anything(), [], expect.any(Date));
    });

    it('should keep the stored stills when the answer had none attached', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });

      await service.syncMovie(550);

      expect(titleStills.save).not.toHaveBeenCalled();
    });

    it('should finish the sync when saving the stills fails', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia, stills: [STILL] });
      titleStills.save.mockRejectedValue(new Error('no space left'));

      await service.syncMovie(550);

      expect(normalizationService.normalizeWatchProviders).toHaveBeenCalled();
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalled();
    });
  });

  describe('syncMovie', () => {
    it('should sync a movie successfully', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue({
        rating: 8.0,
        votes: 5000,
        watchers: 100,
        totalWatchers: 5000,
      });
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: 8.8,
        imdbVotes: 2000000,
        metacritic: 66,
        metascore: 66,
        rottenTomatoes: 79,
      });

      await service.syncMovie(550);

      expect(tmdbAdapter.getMovie).toHaveBeenCalledWith(550);
      expect(traktAdapter.getMovieRatingsByTmdbId).toHaveBeenCalledWith(550);
      expect(aggregatedRatings.getAggregatedRatings).toHaveBeenCalledWith(
        'tt0137523',
        MediaType.MOVIE,
      );
      expect(scoreCalculator.calculate).toHaveBeenCalled();
      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          ratingTrakt: 8.0,
          voteCountTrakt: 5000,
          ratingImdb: 8.8,
          voteCountImdb: 2000000,
          ratingMetacritic: 66,
          ratingRottenTomatoes: 79,
          ratingoScore: 75,
        }),
        undefined,
      );
      expect(mediaRepository.updateLastSyncedAt).toHaveBeenCalledWith(
        'media-item-1',
        expect.any(Date),
      );
    });

    it('should not sync when movie not found in TMDB', async () => {
      tmdbAdapter.getMovie.mockResolvedValue(null);

      await service.syncMovie(999999);

      expect(traktAdapter.getMovieRatingsByTmdbId).not.toHaveBeenCalled();
      expect(mediaRepository.upsert).not.toHaveBeenCalled();
      // Type-scoped (movie id N must never touch show id N) and READY items are preserved
      expect(mediaRepository.updateIngestionStatus).toHaveBeenCalledWith(
        999999,
        MediaType.MOVIE,
        IngestionStatus.IMPORTING,
        { preserveReady: true },
      );
      expect(mediaRepository.updateIngestionStatus).toHaveBeenCalledWith(
        999999,
        MediaType.MOVIE,
        IngestionStatus.FAILED,
        { preserveReady: true },
      );
    });

    it('should scope ingestion status updates and lookups by media type (show)', async () => {
      tmdbAdapter.getShow.mockResolvedValue({ ...mockMedia, type: MediaType.SHOW });
      traktAdapter.getShowRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

      await service.syncShow(550);

      expect(mediaRepository.updateIngestionStatus).toHaveBeenCalledWith(
        550,
        MediaType.SHOW,
        IngestionStatus.IMPORTING,
        { preserveReady: true },
      );
      expect(mediaRepository.findByTmdbId).toHaveBeenCalledWith(550, MediaType.SHOW);
      expect(mediaRepository.findByTmdbId).not.toHaveBeenCalledWith(550, MediaType.MOVIE);
    });

    it('should not downgrade a READY item to FAILED when sync throws', async () => {
      tmdbAdapter.getMovie.mockRejectedValue(new Error('TMDB API Error'));

      await expect(service.syncMovie(550)).rejects.toThrow('TMDB API Error');

      expect(mediaRepository.updateIngestionStatus).toHaveBeenCalledWith(
        550,
        MediaType.MOVIE,
        IngestionStatus.FAILED,
        { preserveReady: true },
      );
      // Never an unconditional FAILED write
      for (const call of mediaRepository.updateIngestionStatus.mock.calls) {
        expect(call[3]).toEqual({ preserveReady: true });
      }
    });

    it('should keep stored score inputs when Trakt and OMDb fail (no degraded score overwrite)', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null); // transient failure
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: null,
        imdbVotes: null,
        metacritic: null,
        metascore: null,
        rottenTomatoes: null,
      });
      mediaRepository.findByIdForScoring.mockResolvedValue({
        id: 'media-item-1',
        ratingImdb: 8.1,
        ratingTrakt: 7.9,
        ratingMetacritic: 70,
        ratingRottenTomatoes: 90,
        voteCountImdb: 1000,
        voteCountTrakt: 500,
        watchersCount: 12,
        totalWatchers: 7777,
      });

      await service.syncMovie(550);

      expect(scoreCalculator.calculate).toHaveBeenCalledWith(
        expect.objectContaining({
          traktTotalWatchers: 7777,
          traktLiveWatchers: 12,
          imdbRating: 8.1,
          traktRating: 7.9,
          metacriticRating: 70,
          rottenTomatoesRating: 90,
          imdbVotes: 1000,
          traktVotes: 500,
        }),
      );
    });

    it('should prefer freshly fetched ratings over stored ones', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue({
        rating: 8.0,
        votes: 5000,
        watchers: 100,
        totalWatchers: 5000,
      });
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: 8.8,
        imdbVotes: 2000000,
        metacritic: 66,
        metascore: 66,
        rottenTomatoes: 79,
      });
      mediaRepository.findByIdForScoring.mockResolvedValue({
        id: 'media-item-1',
        ratingImdb: 1,
        ratingTrakt: 1,
        ratingMetacritic: 1,
        ratingRottenTomatoes: 1,
        voteCountImdb: 1,
        voteCountTrakt: 1,
        watchersCount: 1,
        totalWatchers: 1,
      });

      await service.syncMovie(550);

      expect(scoreCalculator.calculate).toHaveBeenCalledWith(
        expect.objectContaining({ traktTotalWatchers: 5000, imdbRating: 8.8, traktRating: 8.0 }),
      );
    });

    it('should score with fetched data only when the stored-values lookup fails', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByIdForScoring.mockRejectedValue(new Error('DB down'));

      await service.syncMovie(550);

      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    it('should sync with trending data when provided', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

      await service.syncMovie(550, { score: 9999, rank: 1 });

      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          trendingScore: 9999,
          trendingRank: 1,
        }),
        undefined,
      );
    });

    it('should handle missing IMDb ID gracefully', async () => {
      const mediaWithoutImdb = { ...mockMedia, externalIds: { tmdbId: 550 } };
      tmdbAdapter.getMovie.mockResolvedValue(mediaWithoutImdb);
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue({
        rating: 7.5,
        votes: 3000,
        watchers: 50,
        totalWatchers: 2000,
      });

      await service.syncMovie(550);

      expect(aggregatedRatings.getAggregatedRatings).not.toHaveBeenCalled();
      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    it('should handle null ratings from external sources', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

      await service.syncMovie(550);

      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          ratingoScore: 75, // Score still calculated
        }),
        undefined,
      );
    });

    it('should NOT pass null external ratings from OMDb (preserve existing values filled by other sources)', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      // OMDb-like partial response: imdb present, but RT/MC/votes missing
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: 8.2,
        imdbVotes: null,
        metacritic: null,
        metascore: null,
        rottenTomatoes: null,
      });

      await service.syncMovie(550);

      const payload = mediaRepository.upsert.mock.calls[0][0];
      expect(payload).toEqual(expect.objectContaining({ ratingImdb: 8.2 }));
      expect(payload).not.toHaveProperty('voteCountImdb');
      expect(payload).not.toHaveProperty('ratingMetacritic');
      expect(payload).not.toHaveProperty('ratingRottenTomatoes');
    });

    it('should throw error on failure for BullMQ retry', async () => {
      tmdbAdapter.getMovie.mockRejectedValue(new Error('TMDB API Error'));

      await expect(service.syncMovie(550)).rejects.toThrow('TMDB API Error');
      expect(mediaRepository.upsert).not.toHaveBeenCalled();
    });

    it('should sync movie with videos', async () => {
      const mockVideos = [
        {
          key: 'dQw4w9WgXcQ',
          name: 'Official Trailer',
          site: VideoSiteEnum.YOUTUBE,
          type: VideoTypeEnum.TRAILER,
          official: true,
          language: VideoLanguageEnum.EN,
          country: 'US',
        },
      ];

      const mediaWithVideos = { ...mockMedia, videos: mockVideos };
      tmdbAdapter.getMovie.mockResolvedValue(mediaWithVideos);

      // Mock other calls with empty/default values
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

      await service.syncMovie(550);

      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          videos: mockVideos,
        }),
        undefined,
      );
    });
  });

  describe('Trakt for unreleased movies', () => {
    const now = new Date('2026-11-17T15:00:00Z');

    beforeEach(() => {
      const clock = (service as unknown as { clock: { now: jest.Mock } }).clock;
      clock.now.mockReturnValue(now);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: 7.5,
        imdbVotes: 120,
        metacritic: null,
        metascore: null,
        rottenTomatoes: null,
      });
    });

    it('should skip Trakt but still fetch OMDb for a movie released after now', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: new Date('2026-12-25'),
        details: { theatricalReleaseDate: new Date('2026-12-25') },
      });

      await service.syncMovie(550);

      expect(traktAdapter.getMovieRatingsByTmdbId).not.toHaveBeenCalled();
      expect(aggregatedRatings.getAggregatedRatings).toHaveBeenCalledWith(
        'tt0137523',
        MediaType.MOVIE,
      );
      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ ratingImdb: 7.5, voteCountImdb: 120 }),
        undefined,
      );
    });

    it('should skip Trakt when only the digital release is in the future', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: new Date('2001-01-01'),
        details: { theatricalReleaseDate: null, digitalReleaseDate: new Date('2027-02-01') },
      });

      await service.syncMovie(550);

      expect(traktAdapter.getMovieRatingsByTmdbId).not.toHaveBeenCalled();
    });

    it('should call Trakt once the release moment has passed', async () => {
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: new Date('2026-11-17T00:00:00Z'),
        details: { theatricalReleaseDate: new Date('2026-11-17T00:00:00Z') },
      });

      await service.syncMovie(550);

      expect(traktAdapter.getMovieRatingsByTmdbId).toHaveBeenCalledWith(550);
    });

    it('should call Trakt for a movie without any release date', async () => {
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: null,
        details: { theatricalReleaseDate: null, digitalReleaseDate: null },
      });

      await service.syncMovie(550);

      expect(traktAdapter.getMovieRatingsByTmdbId).toHaveBeenCalledWith(550);
    });

    it('skips Trakt for a show whose first air date is still ahead too', async () => {
      tmdbAdapter.getShow.mockResolvedValue({
        ...mockMedia,
        type: MediaType.SHOW,
        releaseDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });

      await service.syncShow(550);

      expect(traktAdapter.getShowRatingsByTmdbId).not.toHaveBeenCalled();
    });
  });

  describe('syncShow', () => {
    const mockShow = {
      ...mockMedia,
      type: MediaType.SHOW,
      title: 'Test Show',
      slug: 'test-show',
    };

    it('should sync a show successfully', async () => {
      tmdbAdapter.getShow.mockResolvedValue({ ...mockShow });
      traktAdapter.getShowRatingsByTmdbId.mockResolvedValue({
        rating: 8.5,
        votes: 8000,
        watchers: 200,
        totalWatchers: 10000,
      });
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: 9.0,
        imdbVotes: 1500000,
        metacritic: 80,
        metascore: 80,
        rottenTomatoes: 95,
      });

      await service.syncShow(1000);

      expect(tmdbAdapter.getShow).toHaveBeenCalledWith(1000);
      expect(traktAdapter.getShowRatingsByTmdbId).toHaveBeenCalledWith(1000);
      expect(aggregatedRatings.getAggregatedRatings).toHaveBeenCalledWith(
        'tt0137523',
        MediaType.SHOW,
      );
      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    it('skips Trakt and OMDb/MDBList for a show awaiting its premiere, and still saves it', async () => {
      tmdbAdapter.getShow.mockResolvedValue({
        ...mockShow,
        releaseDate: daysFromNow(60),
        details: { status: 'In Production', seasons: [] },
      });

      await service.syncShow(1000);

      expect(traktAdapter.getShowRatingsByTmdbId).not.toHaveBeenCalled();
      expect(aggregatedRatings.getAggregatedRatings).not.toHaveBeenCalled();
      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    it('treats an aired special as not yet premiered', async () => {
      tmdbAdapter.getShow.mockResolvedValue({
        ...mockShow,
        releaseDate: daysFromNow(60),
        details: {
          status: 'Planned',
          seasons: [
            { number: 0, episodes: [{ number: 1, title: 'Teaser', airDate: daysFromNow(-5) }] },
          ],
        },
      });

      await service.syncShow(1000);

      expect(traktAdapter.getShowRatingsByTmdbId).not.toHaveBeenCalled();
    });

    it('fetches ratings once a regular episode has aired', async () => {
      tmdbAdapter.getShow.mockResolvedValue({
        ...mockShow,
        releaseDate: daysFromNow(60),
        details: {
          status: 'Returning Series',
          seasons: [
            { number: 1, episodes: [{ number: 1, title: 'Pilot', airDate: daysFromNow(-1) }] },
          ],
        },
      });
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

      await service.syncShow(1000);

      expect(traktAdapter.getShowRatingsByTmdbId).toHaveBeenCalledWith(1000);
      expect(aggregatedRatings.getAggregatedRatings).toHaveBeenCalled();
    });

    it('should not sync when show not found in TMDB', async () => {
      tmdbAdapter.getShow.mockResolvedValue(null);

      await service.syncShow(999999);

      expect(traktAdapter.getShowRatingsByTmdbId).not.toHaveBeenCalled();
      expect(mediaRepository.upsert).not.toHaveBeenCalled();
    });
  });

  describe('refreshMedia', () => {
    it('protects aired episodes and says that the title was updated', async () => {
      tmdbAdapter.getShow.mockResolvedValue({ ...mockMedia, type: MediaType.SHOW });

      await expect(service.refreshMedia(7, MediaType.SHOW, 'job-1')).resolves.toBe('updated');

      expect(mediaRepository.upsert).toHaveBeenCalledWith(expect.anything(), {
        keepsEpisodesAiredBy: expect.any(Date),
      });
    });

    it('says when TMDB no longer has the title and writes nothing', async () => {
      tmdbAdapter.getMovie.mockResolvedValue(null);

      await expect(service.refreshMedia(7, MediaType.MOVIE)).resolves.toBe('not_on_source');

      expect(mediaRepository.upsert).not.toHaveBeenCalled();
    });
  });

  describe('getTrending', () => {
    it('should fetch trending media from TMDB', async () => {
      const mockTrending = [
        { tmdbId: 1, type: MediaType.MOVIE },
        { tmdbId: 2, type: MediaType.MOVIE },
        { tmdbId: 100, type: MediaType.SHOW },
      ];
      tmdbAdapter.getTrending.mockResolvedValue(mockTrending);

      const result = await service.getTrending(1);

      expect(result).toEqual(mockTrending);
      expect(tmdbAdapter.getTrending).toHaveBeenCalledWith(1, undefined);
    });

    it('should use default page 1', async () => {
      tmdbAdapter.getTrending.mockResolvedValue([]);

      await service.getTrending();

      expect(tmdbAdapter.getTrending).toHaveBeenCalledWith(1, undefined);
    });
  });

  describe('parallel fetching', () => {
    it('should fetch Trakt and OMDb ratings in parallel', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });

      // Simulate slow API calls
      const traktPromise = new Promise<any>((resolve) =>
        setTimeout(() => resolve({ rating: 8.0, votes: 5000 }), 50),
      );
      const omdbPromise = new Promise<any>((resolve) =>
        setTimeout(() => resolve({ imdbRating: 8.5, imdbVotes: 1000000 }), 50),
      );

      traktAdapter.getMovieRatingsByTmdbId.mockReturnValue(traktPromise);
      aggregatedRatings.getAggregatedRatings.mockReturnValue(omdbPromise);

      const start = Date.now();
      await service.syncMovie(550);
      const duration = Date.now() - start;
      // Should complete in ~50ms (parallel) not ~100ms (sequential)
      // Using 250ms threshold to account for CI/test environment variance
      expect(duration).toBeLessThan(250);
    });
  });

  describe('score calculation', () => {
    it('should pass correct data to score calculator', async () => {
      const media = {
        ...mockMedia,
        popularity: 150,
        releaseDate: new Date('2023-06-15'),
      };
      tmdbAdapter.getMovie.mockResolvedValue(media);
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue({
        rating: 7.8,
        votes: 4000,
        watchers: 80,
        totalWatchers: 3000,
      });
      aggregatedRatings.getAggregatedRatings.mockResolvedValue({
        imdbRating: 7.5,
        imdbVotes: 50000,
        metacritic: 65,
        metascore: 65,
        rottenTomatoes: 70,
      });

      await service.syncMovie(550);

      expect(scoreCalculator.calculate).toHaveBeenCalledWith(
        expect.objectContaining({
          tmdbPopularity: 150,
          traktTotalWatchers: 3000, // From Trakt /stats endpoint
          traktLiveWatchers: 80, // From Trakt /watching endpoint
          imdbRating: 7.5,
          traktRating: 7.8,
          metacriticRating: 65,
          rottenTomatoesRating: 70,
          imdbVotes: 50000,
          traktVotes: 4000,
        }),
      );
    });
  });

  describe('TVMaze enrichment', () => {
    it('should enrich show with TVMaze episodes and calculate nextAirDate', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);

      const mockShow = {
        ...mockMedia,
        type: MediaType.SHOW,
        details: {
          seasons: [{ number: 1, name: 'Season 1', tmdbId: 101, episodeCount: 0, episodes: [] }],
        },
      };

      const enrichedShow = {
        ...mockShow,
        details: {
          ...mockShow.details,
          seasons: [
            {
              number: 1,
              name: 'Season 1',
              tmdbId: 101,
              episodeCount: 2,
              episodes: [
                { number: 1, title: 'Ep 1', airDate: new Date('2020-01-01') },
                { number: 2, title: 'Ep 2', airDate: futureDate },
              ],
            },
          ],
          nextAirDate: futureDate,
        },
      };

      tmdbAdapter.getShow.mockResolvedValue(mockShow);
      tvMazeEnrichment.enrich.mockResolvedValue(enrichedShow);

      await service.syncShow(1000);

      expect(tvMazeEnrichment.enrich).toHaveBeenCalledWith(mockShow);
      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          details: expect.objectContaining({
            nextAirDate: futureDate,
          }),
        }),
        undefined,
      );
    });

    describe('when TVMaze is unavailable', () => {
      const tmdbShow: any = {
        ...mockMedia,
        type: MediaType.SHOW,
        details: {
          status: 'Returning Series',
          totalSeasons: 2,
          totalEpisodes: 16,
          lastAirDate: new Date('2026-11-20T00:00:00Z'),
          seasons: [
            { number: 1, tmdbId: 101, episodeCount: 8, episodes: [] },
            { number: 2, tmdbId: 102, episodeCount: 8, episodes: [] },
          ],
        },
      };

      beforeEach(() => {
        tmdbAdapter.getShow.mockResolvedValue(tmdbShow);
        tvMazeEnrichment.enrich.mockRejectedValue(new EpisodeScheduleUnavailableError(429, 'slow'));
        mediaRepository.findByTmdbId.mockResolvedValue({
          id: 'media-item-1',
          ingestionStatus: IngestionStatus.READY,
        });
      });

      it('keeps stored episodes and show dates instead of falling back to TMDB', async () => {
        await service.syncShow(1000);

        expect(tmdbAdapter.getSeasonEpisodes).not.toHaveBeenCalled();
        expect(tmdbAdapter.getSeasonsEpisodes).not.toHaveBeenCalled();
        const { details } = mediaRepository.upsert.mock.calls[0][0];
        expect(details).toEqual({ status: 'Returning Series', totalSeasons: 2 });
      });

      it('scores with the stored lastAirDate and writes it back unchanged', async () => {
        const stored = new Date('2026-11-21T01:00:00Z');
        mediaRepository.findByIdForScoring.mockResolvedValue({ lastAirDate: stored });

        await service.syncShow(1000);

        expect(scoreCalculator.calculate).toHaveBeenCalledWith(
          expect.objectContaining({ lastAirDate: stored }),
        );
        expect(mediaRepository.upsert.mock.calls[0][0].details.lastAirDate).toBe(stored);
      });

      it('logs one structured warning with the status code', async () => {
        const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

        await service.syncShow(1000);

        expect(warn).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'TVMaze unavailable',
            tmdbId: 550,
            statusCode: 429,
            keptStoredEpisodes: true,
          }),
        );
        warn.mockRestore();
      });

      it('falls back to TMDB episodes for a show imported for the first time', async () => {
        mediaRepository.findByTmdbId.mockResolvedValue({
          id: 'media-item-1',
          ingestionStatus: IngestionStatus.IMPORTING,
        });
        tmdbAdapter.getSeasonEpisodes.mockResolvedValue([
          { number: 1, title: 'Серія 1', airDate: new Date('2026-01-15T12:00:00Z') },
        ]);

        await service.syncShow(1000);

        expect(tmdbAdapter.getSeasonEpisodes).toHaveBeenCalledTimes(2);
        expect(mediaRepository.upsert.mock.calls[0][0].details.seasons).toHaveLength(2);
      });

      it('keeps stored data when it cannot tell whether the show was synced before', async () => {
        mediaRepository.findByTmdbId.mockRejectedValueOnce(new Error('db down'));

        await service.syncShow(1000);

        expect(tmdbAdapter.getSeasonEpisodes).not.toHaveBeenCalled();
      });

      it('also keeps stored data when enrichment breaks unexpectedly', async () => {
        tvMazeEnrichment.enrich.mockRejectedValue(new Error('bug'));

        await service.syncShow(1000);

        expect(tmdbAdapter.getSeasonEpisodes).not.toHaveBeenCalled();
        expect(mediaRepository.upsert.mock.calls[0][0].details.seasons).toBeUndefined();
      });
    });
  });

  describe('TMDB episode details on TVMaze seasons', () => {
    const tvMazeShow = (seasons: unknown[]) => ({
      ...mockMedia,
      type: MediaType.SHOW,
      details: { seasons },
    });
    const persistedSeasons = () =>
      (mediaRepository.upsert.mock.calls[0][0] as any).details.seasons as any[];

    it('replaces TVMaze texts with Ukrainian TMDB texts and keeps TVMaze dates', async () => {
      const airDate = new Date('2026-01-15T02:00:00Z');
      const show = tvMazeShow([
        {
          number: 1,
          episodeCount: 2,
          episodes: [
            { number: 1, title: 'Winter Is Coming', overview: 'English', airDate },
            { number: 2, title: 'The Kingsroad', overview: 'English 2', airDate },
          ],
        },
      ]);
      tmdbAdapter.getShow.mockResolvedValue(show);
      tvMazeEnrichment.enrich.mockResolvedValue(show);
      tmdbAdapter.getSeasonsEpisodes.mockResolvedValue({
        episodesBySeason: new Map([
          [
            1,
            [
              {
                tmdbId: 101,
                number: 1,
                title: 'Зима близько',
                overview: 'Український опис',
                airDate,
              },
              { tmdbId: 102, number: 2, title: 'Серія 2', overview: null, airDate },
            ],
          ],
        ]),
        failedSeasons: [],
        listedSeasons: [1],
      });

      await service.syncShow(1399);

      expect(tmdbAdapter.getSeasonsEpisodes).toHaveBeenCalledWith(550, [1]);
      const fromTvMazeOnly = { runtime: null, stillPath: null, rating: null };
      expect(persistedSeasons()[0].episodes).toEqual([
        {
          number: 1,
          title: 'Зима близько',
          overview: 'Український опис',
          airDate,
          ...fromTvMazeOnly,
        },
        { number: 2, title: 'The Kingsroad', overview: 'English 2', airDate, ...fromTvMazeOnly },
      ]);
    });

    describe('episode alignment', () => {
      const alignedShow = (): void => {
        const airDate = new Date('2026-01-15T02:00:00Z');
        const show = tvMazeShow([
          {
            number: 1,
            episodeCount: 1,
            episodes: [{ number: 1, title: 'Winter Is Coming', overview: 'English', airDate }],
          },
        ]);
        tmdbAdapter.getShow.mockResolvedValue(show);
        tvMazeEnrichment.enrich.mockResolvedValue(show);
        tmdbAdapter.getSeasonsEpisodes.mockResolvedValue({
          episodesBySeason: new Map([
            [1, [{ tmdbId: 101, number: 1, title: 'Зима близько', overview: 'Опис', airDate }]],
          ]),
          failedSeasons: [],
          listedSeasons: [1],
        });
        alignmentRepository.findShowId.mockResolvedValue('show-1');
      };

      it('saves the alignment after the show is persisted', async () => {
        alignedShow();

        await service.syncShow(1399);

        expect(alignmentRepository.save).toHaveBeenCalledTimes(1);
        expect(alignmentRepository.save).toHaveBeenCalledWith(
          'show-1',
          expect.objectContaining({ aired: expect.any(Number), paired: expect.any(Number) }),
          [expect.objectContaining({ number: 1, tmdbEpisodeId: 101 })],
          expect.any(Date),
        );
        expect(mediaRepository.upsert.mock.invocationCallOrder[0]).toBeLessThan(
          alignmentRepository.save.mock.invocationCallOrder[0],
        );
      });

      it('does not fail the sync when saving the alignment fails', async () => {
        alignedShow();
        alignmentRepository.save.mockRejectedValue(new Error('db down'));

        await expect(service.syncShow(1399)).resolves.not.toThrow();

        expect(alignmentRepository.save).toHaveBeenCalledTimes(1);
        expect(mediaRepository.updateLastSyncedAt).toHaveBeenCalled();
      });
    });

    it('fills a missing still, runtime and rating from TMDB and dates the season', async () => {
      const airDate = new Date('2002-01-21T00:00:00Z');
      const show = tvMazeShow([
        {
          number: 3,
          episodeCount: 1,
          episodes: [{ number: 1, title: 'The Algae', airDate, stillPath: null, runtime: null }],
        },
      ]);
      tmdbAdapter.getShow.mockResolvedValue(show);
      tvMazeEnrichment.enrich.mockResolvedValue(show);
      tmdbAdapter.getSeasonsEpisodes.mockResolvedValue({
        episodesBySeason: new Map([
          [
            3,
            [
              {
                tmdbId: 301,
                number: 1,
                title: 'Серія 1',
                airDate,
                stillPath: '/still.jpg',
                runtime: 11,
                rating: 7,
              },
            ],
          ],
        ]),
        failedSeasons: [],
        listedSeasons: [3],
      });

      await service.syncShow(387);

      const [season] = persistedSeasons();
      expect(season.airDate).toBe(airDate);
      expect(season.episodes[0]).toMatchObject({
        title: 'The Algae',
        airDate,
        stillPath: '/still.jpg',
        runtime: 11,
        rating: 7,
      });
    });

    it('takes a TMDB date only once it has safely passed and moves lastAirDate with it', async () => {
      const now = new Date('2026-11-27T12:00:00Z');
      (
        service as unknown as { episodeMerge: { clock: { now: jest.Mock } } }
      ).episodeMerge.clock.now.mockReturnValue(now);
      const tvMazeAired = new Date('2026-11-01T01:00:00Z');
      const show = {
        ...tvMazeShow([
          {
            number: 1,
            episodeCount: 3,
            episodes: [
              { number: 1, title: 'Pilot', airDate: tvMazeAired },
              { number: 2, title: 'Друга серія', airDate: null },
              { number: 3, title: 'Фінал сезону', airDate: null },
            ],
          },
        ]),
      };
      show.details = { ...show.details, lastAirDate: tvMazeAired, nextAirDate: null } as never;
      tmdbAdapter.getShow.mockResolvedValue(show);
      tvMazeEnrichment.enrich.mockResolvedValue(show);
      tmdbAdapter.getSeasonsEpisodes.mockResolvedValue({
        episodesBySeason: new Map([
          [
            1,
            [
              { tmdbId: 1, number: 1, title: 'Серія 1', airDate: new Date('2026-10-31T00:00:00Z') },
              {
                tmdbId: 2,
                number: 2,
                title: 'Друга серія',
                airDate: new Date('2026-11-08T00:00:00Z'),
              },
              {
                tmdbId: 3,
                number: 3,
                title: 'Фінал сезону',
                airDate: new Date('2026-11-28T00:00:00Z'),
              },
            ],
          ],
        ]),
        failedSeasons: [],
        listedSeasons: [1],
      });

      await service.syncShow(1399);

      const { details } = mediaRepository.upsert.mock.calls[0][0] as any;
      expect(details.seasons[0].episodes.map((episode: any) => episode.airDate)).toEqual([
        tvMazeAired,
        new Date('2026-11-08T00:00:00Z'),
        null,
      ]);
      expect(details.lastAirDate).toEqual(new Date('2026-11-08T00:00:00Z'));
      expect(details.nextAirDate).toBeNull();
    });

    it('skips specials and seasons already filled from TMDB when asking for episodes', async () => {
      const show = tvMazeShow([
        { number: 0, episodeCount: 1, episodes: [{ number: 1, title: 'Special' }] },
        { number: 1, episodeCount: 1, episodes: [{ tmdbId: 9, number: 1, title: 'Пілот' }] },
        { number: 2, episodeCount: 1, episodes: [{ number: 1, title: 'Return' }] },
      ]);
      tmdbAdapter.getShow.mockResolvedValue(show);
      tvMazeEnrichment.enrich.mockResolvedValue(show);

      await service.syncShow(1399);

      expect(tmdbAdapter.getSeasonsEpisodes).toHaveBeenCalledWith(550, [1, 2]);
    });

    it('keeps TVMaze texts when TMDB fails', async () => {
      const show = tvMazeShow([
        { number: 1, episodeCount: 1, episodes: [{ number: 1, title: 'Pilot' }] },
      ]);
      tmdbAdapter.getShow.mockResolvedValue(show);
      tvMazeEnrichment.enrich.mockResolvedValue(show);
      tmdbAdapter.getSeasonsEpisodes.mockRejectedValue(new Error('TMDB down'));

      await service.syncShow(1399);

      expect(persistedSeasons()[0].episodes).toEqual([{ number: 1, title: 'Pilot' }]);
    });

    it('does not ask TMDB for movies', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);

      await service.syncMovie(550);

      expect(tmdbAdapter.getSeasonsEpisodes).not.toHaveBeenCalled();
    });
  });

  describe('TMDB episode fallback', () => {
    const mockShowWithEmptyEpisodes: any = {
      ...mockMedia,
      type: MediaType.SHOW,
      title: 'Тиха Нава',
      slug: 'tykha-nava',
      details: {
        seasons: [{ number: 1, name: 'Сезон 1', tmdbId: 101, episodeCount: 8, episodes: [] }],
      },
    };

    beforeEach(() => {
      traktAdapter.getShowRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
    });

    it('should fill episodes from TMDB when TVMaze returns empty', async () => {
      tmdbAdapter.getShow.mockResolvedValue({ ...mockShowWithEmptyEpisodes });
      // TVMaze returns media unchanged (no episodes)
      tvMazeEnrichment.enrich.mockResolvedValue({ ...mockShowWithEmptyEpisodes });

      const tmdbEpisodes = [
        {
          tmdbId: 1001,
          number: 1,
          title: 'Серія 1',
          airDate: new Date('2026-01-15'),
          runtime: 50,
          overview: null,
          stillPath: null,
          rating: 7.5,
        },
        {
          tmdbId: 1002,
          number: 2,
          title: 'Серія 2',
          airDate: new Date('2026-01-15'),
          runtime: 57,
          overview: null,
          stillPath: null,
          rating: 8.0,
        },
      ];
      tmdbAdapter.getSeasonEpisodes.mockResolvedValue(tmdbEpisodes);

      await service.syncShow(310537);

      expect(tmdbAdapter.getSeasonEpisodes).toHaveBeenCalledWith(550, 1);
      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          details: expect.objectContaining({
            seasons: expect.arrayContaining([
              expect.objectContaining({
                episodes: tmdbEpisodes,
                episodeCount: 2,
              }),
            ]),
          }),
        }),
        undefined,
      );
    });

    it('should skip fallback when TVMaze already populated episodes', async () => {
      const showWithEpisodes = {
        ...mockShowWithEmptyEpisodes,
        details: {
          seasons: [
            {
              number: 1,
              name: 'Сезон 1',
              tmdbId: 101,
              episodeCount: 2,
              episodes: [
                { number: 1, title: 'Ep 1', airDate: new Date('2026-01-15') },
                { number: 2, title: 'Ep 2', airDate: new Date('2026-01-15') },
              ],
            },
          ],
        },
      };

      tmdbAdapter.getShow.mockResolvedValue({ ...mockShowWithEmptyEpisodes });
      tvMazeEnrichment.enrich.mockResolvedValue(showWithEpisodes);

      await service.syncShow(310537);

      expect(tmdbAdapter.getSeasonEpisodes).not.toHaveBeenCalled();
    });

    it('should handle TMDB fallback failure gracefully', async () => {
      tmdbAdapter.getShow.mockResolvedValue({ ...mockShowWithEmptyEpisodes });
      tvMazeEnrichment.enrich.mockResolvedValue({ ...mockShowWithEmptyEpisodes });
      tmdbAdapter.getSeasonEpisodes.mockRejectedValue(new Error('TMDB error'));

      await service.syncShow(310537);

      // Should still persist (with empty episodes)
      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    it('should not call fallback for movies', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);

      await service.syncMovie(550);

      expect(tmdbAdapter.getSeasonEpisodes).not.toHaveBeenCalled();
    });

    it('should update totalEpisodes after TMDB episode fallback', async () => {
      const showWithStaleTotalEpisodes: any = {
        ...mockShowWithEmptyEpisodes,
        details: {
          totalEpisodes: 4,
          seasons: [{ number: 1, name: 'Сезон 1', tmdbId: 101, episodeCount: 8, episodes: [] }],
        },
      };

      tmdbAdapter.getShow.mockResolvedValue({ ...showWithStaleTotalEpisodes });
      tvMazeEnrichment.enrich.mockResolvedValue({ ...showWithStaleTotalEpisodes });

      const tmdbEpisodes = Array.from({ length: 8 }, (_, i) => ({
        tmdbId: 1000 + i,
        number: i + 1,
        title: `Episode ${i + 1}`,
        airDate: new Date('2026-01-15'),
        runtime: 50,
        overview: null,
        stillPath: null,
        rating: null,
      }));
      tmdbAdapter.getSeasonEpisodes.mockResolvedValue(tmdbEpisodes);

      await service.syncShow(310537);

      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          details: expect.objectContaining({
            totalEpisodes: 8,
          }),
        }),
        undefined,
      );
    });

    it('should lower an overcounted totalEpisodes to the TMDB episode count', async () => {
      const showWithOvercount: any = {
        ...mockShowWithEmptyEpisodes,
        details: {
          totalEpisodes: 10,
          seasons: [{ number: 1, name: 'Сезон 1', tmdbId: 101, episodeCount: 4, episodes: [] }],
        },
      };

      tmdbAdapter.getShow.mockResolvedValue({ ...showWithOvercount });
      tvMazeEnrichment.enrich.mockResolvedValue({ ...showWithOvercount });
      tmdbAdapter.getSeasonEpisodes.mockResolvedValue(
        Array.from({ length: 4 }, (_, i) => ({
          tmdbId: 2000 + i,
          number: i + 1,
          title: `Episode ${i + 1}`,
          airDate: new Date('2026-09-25'),
          runtime: 45,
          overview: null,
          stillPath: null,
          rating: null,
        })),
      );

      await service.syncShow(290720);

      expect(mediaRepository.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          details: expect.objectContaining({ totalEpisodes: 4 }),
        }),
        undefined,
      );
    });
  });

  describe('provider normalization', () => {
    it('should normalize watch providers when present', async () => {
      const mediaWithProviders = {
        ...mockMedia,
        watchProvidersRaw: {
          US: {
            flatrate: [{ providerId: 8, name: 'Netflix' }],
          },
        },
      };
      tmdbAdapter.getMovie.mockResolvedValue(mediaWithProviders);
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550);

      expect(normalizationService.normalizeWatchProviders).toHaveBeenCalledWith(
        'media-123',
        mediaWithProviders.watchProvidersRaw,
      );
    });

    it('should skip normalization when providers are not part of the payload (undefined)', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia, watchProvidersRaw: undefined });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

      await service.syncMovie(550);

      expect(normalizationService.normalizeWatchProviders).not.toHaveBeenCalled();
    });

    it.each([
      ['empty map', {}],
      ['null (TMDB has no UA/US providers)', null],
    ])(
      'should still normalize with an empty map so stale offers get cleared: %s',
      async (_n, raw) => {
        tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia, watchProvidersRaw: raw });
        traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
        aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);

        await service.syncMovie(550);

        expect(normalizationService.normalizeWatchProviders).toHaveBeenCalledWith(
          'media-item-1',
          {},
        );
      },
    );

    it('should handle normalization failure gracefully', async () => {
      const mediaWithProviders = {
        ...mockMedia,
        watchProvidersRaw: {
          US: { flatrate: [{ providerId: 8, name: 'Netflix' }] },
        },
      };
      tmdbAdapter.getMovie.mockResolvedValue(mediaWithProviders);
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });
      normalizationService.normalizeWatchProviders.mockRejectedValue(new Error('DB Error'));

      // Should not throw
      await service.syncMovie(550);

      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    it('should skip normalization when media item not found after persist', async () => {
      const mediaWithProviders = {
        ...mockMedia,
        watchProvidersRaw: {
          US: { flatrate: [{ providerId: 8, name: 'Netflix' }] },
        },
      };
      tmdbAdapter.getMovie.mockResolvedValue(mediaWithProviders);
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue(null);

      await service.syncMovie(550);

      expect(normalizationService.normalizeWatchProviders).not.toHaveBeenCalled();
    });
  });

  describe('catalog evaluation with context', () => {
    it('should evaluate only catalog context when not trending', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550);

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledTimes(1);
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.CATALOG,
      });
    });

    it('should evaluate both catalog and trending contexts when trending data provided', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550, { score: 9999, rank: 1 });

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledTimes(2);
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.CATALOG,
      });
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.TRENDING,
      });
    });

    it('should not evaluate trending context when trending score is 0', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550, { score: 0, rank: 100 });

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledTimes(1);
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.CATALOG,
      });
    });

    it('should also evaluate the upcoming context for a movie released in the future', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: new Date('2999-01-01'),
        details: { theatricalReleaseDate: new Date('2999-01-01') },
      });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550);

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledTimes(2);
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.CATALOG,
      });
      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.UPCOMING,
      });
    });

    it('should use the digital date for a digital-only future movie', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: new Date('2001-01-01'),
        details: { theatricalReleaseDate: null, digitalReleaseDate: new Date('2999-01-01') },
      });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550);

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.UPCOMING,
      });
    });

    it('should keep evaluating the upcoming context on the release day itself', async () => {
      const clock = (service as unknown as { clock: { now: jest.Mock } }).clock;
      clock.now.mockReturnValue(new Date('2026-11-17T15:00:00Z'));
      tmdbAdapter.getMovie.mockResolvedValue({
        ...mockMedia,
        releaseDate: new Date('2026-11-17T00:00:00Z'),
        details: { theatricalReleaseDate: new Date('2026-11-17T00:00:00Z') },
      });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550);

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.UPCOMING,
      });
    });

    it('should evaluate the upcoming context for a show awaiting its premiere', async () => {
      tmdbAdapter.getShow.mockResolvedValue({
        ...mockMedia,
        type: MediaType.SHOW,
        releaseDate: new Date('2999-01-01'),
      });
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncShow(550);

      expect(catalogEvaluator.evaluateOne).toHaveBeenCalledWith({
        mediaItemId: 'media-123',
        context: EvaluationContext.UPCOMING,
      });
    });

    it('should not evaluate the upcoming context for a show that already premiered', async () => {
      tmdbAdapter.getShow.mockResolvedValue({
        ...mockMedia,
        type: MediaType.SHOW,
        releaseDate: new Date('2001-01-01'),
      });
      traktAdapter.getShowRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncShow(550);

      expect(catalogEvaluator.evaluateOne).not.toHaveBeenCalledWith(
        expect.objectContaining({ context: EvaluationContext.UPCOMING }),
      );
    });

    it('should handle evaluation failure gracefully', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });
      catalogEvaluator.evaluateOne.mockRejectedValue(new Error('Evaluation failed'));

      // Should not throw
      await service.syncMovie(550);

      expect(mediaRepository.upsert).toHaveBeenCalled();
    });

    it('should skip evaluation when media item not found after persist', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      // First call for normalization, second for evaluation
      mediaRepository.findByTmdbId.mockResolvedValue(null);

      await service.syncMovie(550);

      expect(catalogEvaluator.evaluateOne).not.toHaveBeenCalled();
    });
  });

  describe('MediaSyncedEvent emission', () => {
    let eventEmitter: jest.Mocked<{ emit: jest.Mock }>;

    beforeEach(() => {
      // Retrieve the mocked EventEmitter2 instance registered in the module
      eventEmitter = (service as any).eventEmitter;
    });

    it('should emit media.synced with correct data after successful syncMovie', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'media-123' });

      await service.syncMovie(550);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'media.synced',
        expect.objectContaining({
          tmdbId: 550,
          type: 'movie',
          mediaItemId: 'media-123',
        }),
      );
    });

    it('should emit media.synced with correct data after successful syncShow', async () => {
      const mockShow = {
        ...mockMedia,
        type: MediaType.SHOW,
        title: 'Test Show',
        slug: 'test-show',
      };
      tmdbAdapter.getShow.mockResolvedValue(mockShow);
      traktAdapter.getShowRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      mediaRepository.findByTmdbId.mockResolvedValue({ id: 'show-456' });

      await service.syncShow(1000);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'media.synced',
        expect.objectContaining({
          tmdbId: 1000,
          type: 'show',
          mediaItemId: 'show-456',
        }),
      );
    });

    it('should NOT emit media.synced when mediaItem is null after persist', async () => {
      tmdbAdapter.getMovie.mockResolvedValue({ ...mockMedia });
      traktAdapter.getMovieRatingsByTmdbId.mockResolvedValue(null);
      aggregatedRatings.getAggregatedRatings.mockResolvedValue(NO_AGGREGATED_RATINGS);
      // findByTmdbId returns null — mediaItem not found after upsert
      mediaRepository.findByTmdbId.mockResolvedValue(null);

      await service.syncMovie(550);

      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });
  });
});
