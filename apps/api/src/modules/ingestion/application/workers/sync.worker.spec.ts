import { Test, TestingModule } from '@nestjs/testing';
import { SyncWorker } from './sync.worker';
import { SyncMediaService } from '../services/sync-media.service';
import { MediaPageCacheService } from '../services/media-page-cache.service';
import { IngestionJob } from '@/modules/ingestion/ingestion.constants';
import { Job } from 'bullmq';
import { MediaType } from '@/common/enums/media-type.enum';
import { ReleaseSignalsPipeline } from '../pipelines/release-signals.pipeline';
import { SnapshotsPipeline } from '../pipelines/snapshots.pipeline';
import { TrendingPipeline } from '../pipelines/trending.pipeline';
import { TrackedShowsPipeline } from '../pipelines/tracked-shows.pipeline';
import { NowPlayingPipeline } from '../pipelines/now-playing.pipeline';
import { NewReleasesPipeline } from '../pipelines/new-releases.pipeline';
import { AnticipatedShowsPipeline } from '../pipelines/anticipated-shows.pipeline';
import { UpcomingMoviesPipeline } from '../pipelines/upcoming-movies.pipeline';
import { BackfillAltTitlesPipeline } from '../pipelines/backfill-alt-titles.pipeline';
import { BackfillEpisodeDetailsPipeline } from '../pipelines/backfill-episode-details.pipeline';
import { RefreshEpisodeTextsPipeline } from '../pipelines/refresh-episode-texts.pipeline';
import { AlignShowEpisodesPipeline } from '../pipelines/align-show-episodes.pipeline';
import { BackfillEnglishTitlesPipeline } from '../pipelines/backfill-english-titles.pipeline';
import { BackfillEpisodeOriginalTitlesPipeline } from '../pipelines/backfill-episode-original-titles.pipeline';
import { BackfillImdbPipeline } from '../pipelines/backfill-imdb.pipeline';
import { BackfillMdblistRatingsPipeline } from '../pipelines/backfill-mdblist-ratings.pipeline';
import { TitleCreditsBackfillPipeline } from '../pipelines/title-credits-backfill.pipeline';
import { TitleStillsBackfillPipeline } from '../pipelines/title-stills-backfill.pipeline';
import { destroyTraktRateLimiter } from '@/modules/trakt/infrastructure/adapters/base-trakt-http';
import { OverrideDriftService, UnusedImagesService } from '@/modules/fixes/public';
import {
  FollowedPeopleSyncService,
  PersonCreditsCleanupService,
  PersonStubCleanupService,
} from '@/modules/people/public';

afterAll(() => {
  destroyTraktRateLimiter();
});

describe('SyncWorker', () => {
  let worker: SyncWorker;
  let syncService: any;
  let snapshotsPipeline: any;
  let releaseSignalsPipeline: { sample: jest.Mock };
  let trendingPipeline: any;
  let trackedShowsPipeline: any;
  let nowPlayingPipeline: any;
  let newReleasesPipeline: any;
  let upcomingMoviesPipeline: any;
  let anticipatedShowsPipeline: { sync: jest.Mock };
  let backfillImdbPipeline: any;
  let backfillAltTitlesPipeline: any;
  let backfillEpisodeDetailsPipeline: any;
  let refreshEpisodeTextsPipeline: { dispatch: jest.Mock };
  let alignShowEpisodesPipeline: any;
  let backfillEpisodeOriginalTitlesPipeline: any;
  let backfillEnglishTitlesPipeline: any;
  let backfillMdblistRatingsPipeline: any;
  let titleCreditsBackfillPipeline: { dispatch: jest.Mock };
  let titleStillsBackfillPipeline: { dispatch: jest.Mock };
  let mediaPageCache: any;
  let followedPeopleSync: { dispatch: jest.Mock };
  let personCreditsCleanup: { evictUnfollowed: jest.Mock };
  let personStubCleanup: { deleteStubsCoveredByCredits: jest.Mock };
  let overrideDrift: { healAll: jest.Mock };
  let unusedImages: { clean: jest.Mock };

  beforeEach(async () => {
    followedPeopleSync = { dispatch: jest.fn().mockResolvedValue(undefined) };
    personCreditsCleanup = { evictUnfollowed: jest.fn().mockResolvedValue(undefined) };
    personStubCleanup = { deleteStubsCoveredByCredits: jest.fn().mockResolvedValue(undefined) };
    overrideDrift = { healAll: jest.fn().mockResolvedValue(undefined) };
    unusedImages = { clean: jest.fn().mockResolvedValue(undefined) };
    mediaPageCache = {
      invalidateAfterSync: jest.fn().mockResolvedValue(undefined),
    };

    syncService = {
      syncMovie: jest.fn().mockResolvedValue(undefined),
      syncShow: jest.fn().mockResolvedValue(undefined),
    };

    snapshotsPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    trendingPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processPage: jest.fn().mockResolvedValue(undefined),
      processStats: jest.fn().mockResolvedValue(undefined),
      processFull: jest.fn().mockResolvedValue(undefined),
    };

    trackedShowsPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processBatch: jest.fn().mockResolvedValue(undefined),
    };

    nowPlayingPipeline = {
      sync: jest.fn().mockResolvedValue(undefined),
      updateFlags: jest.fn().mockResolvedValue(undefined),
    };

    newReleasesPipeline = {
      sync: jest.fn().mockResolvedValue(undefined),
    };

    upcomingMoviesPipeline = {
      sync: jest.fn().mockResolvedValue(undefined),
      refresh: jest.fn().mockResolvedValue(undefined),
    };

    releaseSignalsPipeline = { sample: jest.fn().mockResolvedValue(undefined) };

    anticipatedShowsPipeline = {
      sync: jest.fn().mockResolvedValue(undefined),
    };

    backfillImdbPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    backfillAltTitlesPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    backfillEpisodeDetailsPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
    };

    refreshEpisodeTextsPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
    };

    alignShowEpisodesPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    backfillEpisodeOriginalTitlesPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    backfillEnglishTitlesPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    titleCreditsBackfillPipeline = { dispatch: jest.fn().mockResolvedValue({ titlesQueued: 3 }) };
    titleStillsBackfillPipeline = { dispatch: jest.fn().mockResolvedValue(undefined) };
    backfillMdblistRatingsPipeline = {
      dispatch: jest.fn().mockResolvedValue(undefined),
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncWorker,
        { provide: SyncMediaService, useValue: syncService },
        { provide: ReleaseSignalsPipeline, useValue: releaseSignalsPipeline },
        { provide: SnapshotsPipeline, useValue: snapshotsPipeline },
        { provide: TrendingPipeline, useValue: trendingPipeline },
        { provide: TrackedShowsPipeline, useValue: trackedShowsPipeline },
        { provide: NowPlayingPipeline, useValue: nowPlayingPipeline },
        { provide: NewReleasesPipeline, useValue: newReleasesPipeline },
        { provide: UpcomingMoviesPipeline, useValue: upcomingMoviesPipeline },
        { provide: AnticipatedShowsPipeline, useValue: anticipatedShowsPipeline },
        { provide: BackfillImdbPipeline, useValue: backfillImdbPipeline },
        { provide: BackfillAltTitlesPipeline, useValue: backfillAltTitlesPipeline },
        { provide: BackfillEpisodeDetailsPipeline, useValue: backfillEpisodeDetailsPipeline },
        { provide: RefreshEpisodeTextsPipeline, useValue: refreshEpisodeTextsPipeline },
        { provide: AlignShowEpisodesPipeline, useValue: alignShowEpisodesPipeline },
        {
          provide: BackfillEpisodeOriginalTitlesPipeline,
          useValue: backfillEpisodeOriginalTitlesPipeline,
        },
        { provide: BackfillEnglishTitlesPipeline, useValue: backfillEnglishTitlesPipeline },
        { provide: BackfillMdblistRatingsPipeline, useValue: backfillMdblistRatingsPipeline },
        { provide: TitleCreditsBackfillPipeline, useValue: titleCreditsBackfillPipeline },
        { provide: TitleStillsBackfillPipeline, useValue: titleStillsBackfillPipeline },
        { provide: MediaPageCacheService, useValue: mediaPageCache },
        { provide: FollowedPeopleSyncService, useValue: followedPeopleSync },
        { provide: PersonCreditsCleanupService, useValue: personCreditsCleanup },
        { provide: PersonStubCleanupService, useValue: personStubCleanup },
        { provide: OverrideDriftService, useValue: overrideDrift },
        { provide: UnusedImagesService, useValue: unusedImages },
      ],
    }).compile();

    worker = module.get<SyncWorker>(SyncWorker);
  });

  describe('process - people jobs', () => {
    it('dispatches the daily sync of followed people', async () => {
      await worker.process({ name: IngestionJob.SYNC_FOLLOWED_PEOPLE, data: {}, id: 'p-1' } as Job);
      expect(followedPeopleSync.dispatch).toHaveBeenCalledTimes(1);
    });

    it('runs the weekly eviction of unfollowed filmographies', async () => {
      await worker.process({
        name: IngestionJob.CLEANUP_PERSON_CREDITS,
        data: {},
        id: 'p-2',
      } as Job);
      expect(personCreditsCleanup.evictUnfollowed).toHaveBeenCalledTimes(1);
      expect(personStubCleanup.deleteStubsCoveredByCredits).toHaveBeenCalledTimes(1);
    });
  });

  it('delegates the nightly check of our texts', async () => {
    await worker.process({ name: IngestionJob.CHECK_OVERRIDES_DRIFT, data: {}, id: 'd-1' } as Job);

    expect(overrideDrift.healAll).toHaveBeenCalledTimes(1);
  });

  it('delegates the nightly cleanup of uploaded pictures', async () => {
    await worker.process({ name: IngestionJob.CLEAN_UNUSED_IMAGES, data: {}, id: 'c-1' } as Job);

    expect(unusedImages.clean).toHaveBeenCalledTimes(1);
  });

  describe('process - direct sync jobs', () => {
    it('should process SYNC_MOVIE job', async () => {
      const job = { name: IngestionJob.SYNC_MOVIE, data: { tmdbId: 550 }, id: 'test-job-1' } as Job;
      await worker.process(job);
      expect(syncService.syncMovie).toHaveBeenCalledWith(550, undefined, 'test-job-1');
    });

    it('should process SYNC_SHOW job with trending data', async () => {
      const job = {
        name: IngestionJob.SYNC_SHOW,
        data: { tmdbId: 100, trending: { score: 9999, rank: 2 } },
        id: 'test-job-2',
      } as Job;
      await worker.process(job);
      expect(syncService.syncShow).toHaveBeenCalledWith(
        100,
        { score: 9999, rank: 2 },
        'test-job-2',
      );
    });

    it('invalidates the web page after a requested movie sync', async () => {
      const job = {
        name: IngestionJob.SYNC_MOVIE,
        data: { tmdbId: 550, userRequested: true },
        id: 'import-1',
      } as Job;
      await worker.process(job);
      expect(mediaPageCache.invalidateAfterSync).toHaveBeenCalledWith(550, MediaType.MOVIE);
    });

    it('invalidates the web page after a requested show sync', async () => {
      const job = {
        name: IngestionJob.SYNC_SHOW,
        data: { tmdbId: 100, userRequested: true },
        id: 'import-2',
      } as Job;
      await worker.process(job);
      expect(mediaPageCache.invalidateAfterSync).toHaveBeenCalledWith(100, MediaType.SHOW);
    });

    it('does not invalidate the web page for background syncs', async () => {
      const job = {
        name: IngestionJob.SYNC_SHOW,
        data: { tmdbId: 100, trending: { score: 1, rank: 1 } },
        id: 'trending-1',
      } as Job;
      await worker.process(job);
      expect(mediaPageCache.invalidateAfterSync).not.toHaveBeenCalled();
    });

    it('does not invalidate the web page when the sync fails', async () => {
      syncService.syncMovie.mockRejectedValue(new Error('TMDB down'));
      const job = {
        name: IngestionJob.SYNC_MOVIE,
        data: { tmdbId: 550, userRequested: true },
        id: 'import-3',
      } as Job;
      await expect(worker.process(job)).rejects.toThrow('TMDB down');
      expect(mediaPageCache.invalidateAfterSync).not.toHaveBeenCalled();
    });
  });

  describe('process - snapshots pipeline', () => {
    it('should delegate SYNC_SNAPSHOTS_DISPATCHER to snapshots pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_SNAPSHOTS_DISPATCHER,
        data: { region: 'UA' },
        id: '3',
      } as Job;
      await worker.process(job);
      expect(snapshotsPipeline.dispatch).toHaveBeenCalledWith('UA');
    });
  });

  describe('process - episode details backfill', () => {
    it('should delegate BACKFILL_EPISODE_DETAILS_DISPATCHER to the episode details pipeline', async () => {
      const job = {
        name: IngestionJob.BACKFILL_EPISODE_DETAILS_DISPATCHER,
        data: {},
        id: 'episode-details',
      } as Job;
      await worker.process(job);
      expect(backfillEpisodeDetailsPipeline.dispatch).toHaveBeenCalled();
    });

    it('delegates SYNC_TMDB_CHANGES to the episode texts refresh', async () => {
      const job = { name: IngestionJob.SYNC_TMDB_CHANGES, data: {}, id: 'tmdb-changes' } as Job;
      await worker.process(job);
      expect(refreshEpisodeTextsPipeline.dispatch).toHaveBeenCalled();
    });
  });

  describe('process - title credits backfill', () => {
    it('delegates the nightly dispatcher to the title credits backfill', async () => {
      await worker.process({
        name: IngestionJob.BACKFILL_TITLE_CREDITS_DISPATCHER,
        data: {},
        id: 'title-credits',
      } as Job);
      expect(titleCreditsBackfillPipeline.dispatch).toHaveBeenCalledTimes(1);
    });

    it('should delegate the stills dispatcher to the stills pipeline', async () => {
      await worker.process({
        name: IngestionJob.BACKFILL_TITLE_STILLS_DISPATCHER,
        data: {},
        id: 'title-stills',
      } as Job);
      expect(titleStillsBackfillPipeline.dispatch).toHaveBeenCalledTimes(1);
    });
  });

  describe('process - episode alignment', () => {
    it('should delegate the align dispatcher and items to the align pipeline', async () => {
      await worker.process({
        name: IngestionJob.ALIGN_SHOW_EPISODES_DISPATCHER,
        data: {},
        id: 'align',
      } as Job);
      await worker.process({
        name: IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
        data: { showId: 'show-a', tmdbId: 387 },
        id: 'align-item',
      } as Job);

      expect(alignShowEpisodesPipeline.dispatch).toHaveBeenCalled();
      expect(alignShowEpisodesPipeline.processItem).toHaveBeenCalledWith({
        showId: 'show-a',
        tmdbId: 387,
      });
    });
  });

  describe('process - English titles backfill', () => {
    it('delegates the dispatcher and items', async () => {
      await worker.process({
        name: IngestionJob.BACKFILL_ENGLISH_TITLES_DISPATCHER,
        data: {},
        id: 'english',
      } as Job);
      await worker.process({
        name: IngestionJob.BACKFILL_ENGLISH_TITLES_ITEM,
        data: { mediaItemId: 'm1', tmdbId: 95479, type: MediaType.SHOW },
        id: 'english-item',
      } as Job);

      expect(backfillEnglishTitlesPipeline.dispatch).toHaveBeenCalled();
      expect(backfillEnglishTitlesPipeline.processItem).toHaveBeenCalledWith({
        mediaItemId: 'm1',
        tmdbId: 95479,
        type: MediaType.SHOW,
      });
    });
  });

  describe('process - episode original titles backfill', () => {
    it('delegates the dispatcher and items, passing a missing IMDb id as null', async () => {
      await worker.process({
        name: IngestionJob.BACKFILL_EPISODE_ORIGINAL_TITLES_DISPATCHER,
        data: {},
        id: 'originals',
      } as Job);
      await worker.process({
        name: IngestionJob.BACKFILL_EPISODE_ORIGINAL_TITLES_ITEM,
        data: {
          showId: 'show-a',
          tmdbId: 1418,
          titles: ['The Big Bang Theory'],
          firstAirYear: 2007,
        },
        id: 'originals-item',
      } as Job);

      expect(backfillEpisodeOriginalTitlesPipeline.dispatch).toHaveBeenCalled();
      expect(backfillEpisodeOriginalTitlesPipeline.processItem).toHaveBeenCalledWith({
        showId: 'show-a',
        tmdbId: 1418,
        imdbId: null,
        titles: ['The Big Bang Theory'],
        firstAirYear: 2007,
        originalLanguage: null,
      });
    });
  });

  describe('process - trending pipeline', () => {
    it('should delegate SYNC_TRENDING_DISPATCHER to trending pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_TRENDING_DISPATCHER,
        data: { pages: 5, syncStats: true, force: false },
        id: '5',
      } as Job;
      await worker.process(job);
      expect(trendingPipeline.dispatch).toHaveBeenCalledWith(5, true, false);
    });

    it('should delegate SYNC_TRENDING_PAGE to trending pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_TRENDING_PAGE,
        data: { type: MediaType.MOVIE, page: 1 },
        id: 'trending-page-6',
      } as Job;
      await worker.process(job);
      expect(trendingPipeline.processPage).toHaveBeenCalledWith(MediaType.MOVIE, 1, 'g-page-6');
    });

    it('should delegate SYNC_TRENDING_STATS to trending pipeline', async () => {
      const since = new Date().toISOString();
      const job = {
        name: IngestionJob.SYNC_TRENDING_STATS,
        data: { since, limit: 200 },
        id: '7',
      } as Job;
      await worker.process(job);
      expect(trendingPipeline.processStats).toHaveBeenCalledWith(since, 200);
    });

    it('should delegate SYNC_TRENDING_FULL to trending pipeline (deprecated)', async () => {
      const job = {
        name: IngestionJob.SYNC_TRENDING_FULL,
        data: { page: 1, syncStats: true, type: MediaType.MOVIE },
        id: '8',
      } as Job;
      await worker.process(job);
      expect(trendingPipeline.processFull).toHaveBeenCalledWith(1, true, MediaType.MOVIE);
    });
  });

  describe('process - tracked shows pipeline', () => {
    it('should delegate SYNC_TRACKED_SHOWS to tracked shows pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_TRACKED_SHOWS,
        data: { window: '2025122119' },
        id: '9',
      } as Job;
      await worker.process(job);
      expect(trackedShowsPipeline.dispatch).toHaveBeenCalledWith('2025122119');
    });

    it('should delegate SYNC_TRACKED_SHOW_BATCH to tracked shows pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_TRACKED_SHOW_BATCH,
        data: { tmdbIds: [100, 200, 300] },
        id: '10',
      } as Job;
      await worker.process(job);
      expect(trackedShowsPipeline.processBatch).toHaveBeenCalledWith([100, 200, 300]);
    });
  });

  describe('process - now playing pipeline', () => {
    it('should delegate SYNC_NOW_PLAYING to now playing pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_NOW_PLAYING,
        data: { region: 'UA' },
        id: '11',
      } as Job;
      await worker.process(job);
      expect(nowPlayingPipeline.sync).toHaveBeenCalledWith('UA');
    });

    it('should delegate UPDATE_NOW_PLAYING_FLAGS to now playing pipeline', async () => {
      const job = {
        name: IngestionJob.UPDATE_NOW_PLAYING_FLAGS,
        data: { region: 'UA' },
        id: '12',
      } as Job;
      await worker.process(job);
      expect(nowPlayingPipeline.updateFlags).toHaveBeenCalledWith('UA');
    });
  });

  describe('process - new releases pipeline', () => {
    it('should delegate SYNC_NEW_RELEASES to new releases pipeline', async () => {
      const job = {
        name: IngestionJob.SYNC_NEW_RELEASES,
        data: { region: 'UA', daysBack: 30 },
        id: '13',
      } as Job;
      await worker.process(job);
      expect(newReleasesPipeline.sync).toHaveBeenCalledWith('UA', 30);
    });
  });

  it('delegates SAMPLE_RELEASE_SIGNALS to the release signals pipeline', async () => {
    await worker.process({ name: IngestionJob.SAMPLE_RELEASE_SIGNALS, data: {}, id: '17' } as Job);

    expect(releaseSignalsPipeline.sample).toHaveBeenCalled();
  });

  describe('process - anticipated shows pipeline', () => {
    it('should delegate SYNC_ANTICIPATED_SHOWS to the anticipated shows pipeline', async () => {
      const job = { name: IngestionJob.SYNC_ANTICIPATED_SHOWS, data: {}, id: '16' } as Job;
      await worker.process(job);
      expect(anticipatedShowsPipeline.sync).toHaveBeenCalled();
    });
  });

  describe('process - upcoming movies pipeline', () => {
    it('should delegate SYNC_UPCOMING_MOVIES to upcoming movies pipeline', async () => {
      const job = { name: IngestionJob.SYNC_UPCOMING_MOVIES, data: {}, id: '14' } as Job;
      await worker.process(job);
      expect(upcomingMoviesPipeline.sync).toHaveBeenCalled();
    });

    it('should delegate REFRESH_UPCOMING_MOVIES with its scope', async () => {
      const job = {
        name: IngestionJob.REFRESH_UPCOMING_MOVIES,
        data: { scope: 'all' },
        id: '15',
      } as Job;
      await worker.process(job);
      expect(upcomingMoviesPipeline.refresh).toHaveBeenCalledWith('all');
    });
  });

  describe('error handling', () => {
    it('should log and rethrow errors', async () => {
      const error = new Error('Pipeline failed');
      syncService.syncMovie.mockRejectedValue(error);
      const job = { name: IngestionJob.SYNC_MOVIE, data: { tmdbId: 550 }, id: 'err-1' } as Job;

      await expect(worker.process(job)).rejects.toThrow(error);
    });
  });

  describe('unknown job types', () => {
    it('should log warning for unknown job type', async () => {
      const job = { name: 'UNKNOWN_JOB' as any, data: {}, id: 'unknown-1' } as Job;
      const loggerSpy = jest.spyOn((worker as any).logger, 'warn');

      await worker.process(job);

      expect(loggerSpy).toHaveBeenCalledWith('[job:unknown-1] Unknown job type: UNKNOWN_JOB');
    });
  });
});
