import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';

import { type Job } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import { WithJobLogContext } from '@/common/logging/with-job-log-context.decorator';
import { toError } from '@/common/utils/error.utils';
import { WORKER_CONFIG } from '@/config/queue.config';
import { OverrideDriftService, UnusedImagesService } from '@/modules/fixes/public';
import { INGESTION_QUEUE, IngestionJob } from '@/modules/ingestion/ingestion.constants';
import {
  FollowedPeopleSyncService,
  PersonCreditsCleanupService,
  PersonStubCleanupService,
} from '@/modules/people/public';
import {
  type AlignShowEpisodesJobData,
  type BackfillEpisodeOriginalTitlesJobData,
  type SyncMediaJobData,
  type UpcomingMoviesRefreshScopeType,
} from '@/modules/shared/contracts';

import { AlignShowEpisodesPipeline } from '../pipelines/align-show-episodes.pipeline';
import { AnticipatedShowsPipeline } from '../pipelines/anticipated-shows.pipeline';
import { BackfillAltTitlesPipeline } from '../pipelines/backfill-alt-titles.pipeline';
import { BackfillEnglishTitlesPipeline } from '../pipelines/backfill-english-titles.pipeline';
import { BackfillEpisodeDetailsPipeline } from '../pipelines/backfill-episode-details.pipeline';
import { BackfillEpisodeOriginalTitlesPipeline } from '../pipelines/backfill-episode-original-titles.pipeline';
import { BackfillImdbPipeline } from '../pipelines/backfill-imdb.pipeline';
import { BackfillMdblistRatingsPipeline } from '../pipelines/backfill-mdblist-ratings.pipeline';
import { NewReleasesPipeline } from '../pipelines/new-releases.pipeline';
import { NowPlayingPipeline } from '../pipelines/now-playing.pipeline';
import { RefreshEpisodeTextsPipeline } from '../pipelines/refresh-episode-texts.pipeline';
import { ReleaseSignalsPipeline } from '../pipelines/release-signals.pipeline';
import { SnapshotsPipeline } from '../pipelines/snapshots.pipeline';
import { TitleCreditsBackfillPipeline } from '../pipelines/title-credits-backfill.pipeline';
import { TitleStillsBackfillPipeline } from '../pipelines/title-stills-backfill.pipeline';
import { TrackedShowsPipeline } from '../pipelines/tracked-shows.pipeline';
import { TrendingPipeline } from '../pipelines/trending.pipeline';
import { UpcomingMoviesPipeline } from '../pipelines/upcoming-movies.pipeline';
import { MediaPageCacheService } from '../services/media-page-cache.service';
import { SyncMediaService } from '../services/sync-media.service';

// Job ID formatting constants
const JOB_ID_MIN_LENGTH = 12;
const JOB_ID_SUFFIX_LENGTH = 8;

/**
 * Thin worker router: delegates all pipeline logic to specialized pipeline classes.
 * Handles job routing and error logging only.
 *
 * Concurrency: 2 jobs in parallel. Lower than before (was 5) to reduce Trakt API
 * burst pressure. With 4 HTTP calls per job, this means max 8 concurrent requests.
 * Combined with 2 req/s HTTP rate limiter, prevents 429 errors.
 */
@Processor(INGESTION_QUEUE, {
  concurrency: 2,
  lockDuration: WORKER_CONFIG.ingestion.lockDuration,
  limiter: WORKER_CONFIG.ingestion.limiter,
})
export class SyncWorker extends WorkerHost {
  private readonly logger = new Logger(SyncWorker.name);

  constructor(
    private readonly syncService: SyncMediaService,
    private readonly snapshotsPipeline: SnapshotsPipeline,
    private readonly trendingPipeline: TrendingPipeline,
    private readonly trackedShowsPipeline: TrackedShowsPipeline,
    private readonly releaseSignalsPipeline: ReleaseSignalsPipeline,
    private readonly nowPlayingPipeline: NowPlayingPipeline,
    private readonly newReleasesPipeline: NewReleasesPipeline,
    private readonly upcomingMoviesPipeline: UpcomingMoviesPipeline,
    private readonly anticipatedShowsPipeline: AnticipatedShowsPipeline,
    private readonly backfillImdbPipeline: BackfillImdbPipeline,
    private readonly backfillAltTitlesPipeline: BackfillAltTitlesPipeline,
    private readonly backfillEpisodeDetailsPipeline: BackfillEpisodeDetailsPipeline,
    private readonly refreshEpisodeTextsPipeline: RefreshEpisodeTextsPipeline,
    private readonly alignShowEpisodesPipeline: AlignShowEpisodesPipeline,
    private readonly backfillEpisodeOriginalTitlesPipeline: BackfillEpisodeOriginalTitlesPipeline,
    private readonly backfillEnglishTitlesPipeline: BackfillEnglishTitlesPipeline,
    private readonly backfillMdblistRatingsPipeline: BackfillMdblistRatingsPipeline,
    private readonly titleCreditsBackfillPipeline: TitleCreditsBackfillPipeline,
    private readonly titleStillsBackfillPipeline: TitleStillsBackfillPipeline,
    private readonly mediaPageCache: MediaPageCacheService,
    private readonly followedPeopleSync: FollowedPeopleSyncService,
    private readonly personCreditsCleanup: PersonCreditsCleanupService,
    private readonly personStubCleanup: PersonStubCleanupService,
    private readonly overrideDrift: OverrideDriftService,
    private readonly unusedImages: UnusedImagesService,
  ) {
    super();
  }

  /**
   * Extracts short job ID for logging (last 8 chars or full if shorter).
   */
  private shortJobId(jobId: string | undefined): string {
    if (!jobId) return 'unknown';
    return jobId.length > JOB_ID_MIN_LENGTH ? jobId.slice(-JOB_ID_SUFFIX_LENGTH) : jobId;
  }

  private async invalidateWebPageIfUserRequested(
    data: Partial<SyncMediaJobData>,
    type: MediaType,
  ): Promise<void> {
    if (!data.userRequested || data.tmdbId === undefined) return;
    await this.mediaPageCache.invalidateAfterSync(data.tmdbId, type);
  }

  /**
   * Routes jobs to appropriate pipeline handlers.
   * BullMQ handles concurrency and retries automatically.
   */
  @WithJobLogContext(INGESTION_QUEUE)
  async process(
    job: Job<
      Partial<SyncMediaJobData> &
        Partial<AlignShowEpisodesJobData> &
        Partial<Omit<BackfillEpisodeOriginalTitlesJobData, 'imdbId'>> & {
          imdbId?: string | null;
          tmdbIds?: number[];
          trending?: { score: number; rank: number };
          region?: string;
          daysBack?: number;
          page?: number;
          pages?: number;
          syncStats?: boolean;
          force?: boolean;
          type?: MediaType;
          since?: string;
          limit?: number;
          window?: string;
          mediaItemId?: string;
          title?: string;
          originalTitle?: string | null;
          dayId?: string;
          scope?: UpcomingMoviesRefreshScopeType;
        },
      unknown,
      string
    >,
  ): Promise<void> {
    const jid = this.shortJobId(job.id);
    this.logger.debug(`[job:${jid}] Processing ${job.name}`);
    try {
      switch (job.name) {
        // Direct sync jobs
        case IngestionJob.SYNC_MOVIE:
          await this.syncService.syncMovie(job.data.tmdbId!, job.data.trending, jid);
          await this.invalidateWebPageIfUserRequested(job.data, MediaType.MOVIE);
          break;
        case IngestionJob.SYNC_SHOW:
          await this.syncService.syncShow(job.data.tmdbId!, job.data.trending, jid);
          await this.invalidateWebPageIfUserRequested(job.data, MediaType.SHOW);
          break;

        // Snapshots pipeline
        case IngestionJob.SYNC_SNAPSHOTS:
        case IngestionJob.SYNC_SNAPSHOTS_DISPATCHER:
          await this.snapshotsPipeline.dispatch(job.data.region);
          break;

        // Trending pipeline
        case IngestionJob.SYNC_TRENDING_DISPATCHER:
          await this.trendingPipeline.dispatch(job.data.pages, job.data.syncStats, job.data.force);
          break;
        case IngestionJob.SYNC_TRENDING_PAGE:
          await this.trendingPipeline.processPage(job.data.type!, job.data.page!, jid);
          break;
        case IngestionJob.SYNC_TRENDING_STATS:
          await this.trendingPipeline.processStats(job.data.since, job.data.limit);
          break;
        case IngestionJob.SYNC_TRENDING_FULL:
          // @deprecated - kept for backward compatibility
          await this.trendingPipeline.processFull(job.data.page, job.data.syncStats, job.data.type);
          break;

        // Tracked shows pipeline
        case IngestionJob.SYNC_TRACKED_SHOWS:
          await this.trackedShowsPipeline.dispatch(job.data.window);
          break;
        case IngestionJob.SYNC_TRACKED_SHOW_BATCH:
          await this.trackedShowsPipeline.processBatch(job.data.tmdbIds!);
          break;

        case IngestionJob.SAMPLE_RELEASE_SIGNALS:
          await this.releaseSignalsPipeline.sample();
          break;

        // Now playing pipeline
        case IngestionJob.SYNC_NOW_PLAYING:
          await this.nowPlayingPipeline.sync(job.data.region);
          break;
        case IngestionJob.UPDATE_NOW_PLAYING_FLAGS:
          await this.nowPlayingPipeline.updateFlags(job.data.region);
          break;

        // New releases pipeline
        case IngestionJob.SYNC_NEW_RELEASES:
          await this.newReleasesPipeline.sync(job.data.region, job.data.daysBack);
          break;

        case IngestionJob.SYNC_UPCOMING_MOVIES:
          await this.upcomingMoviesPipeline.sync();
          break;
        case IngestionJob.REFRESH_UPCOMING_MOVIES:
          await this.upcomingMoviesPipeline.refresh(job.data.scope);
          break;
        case IngestionJob.SYNC_ANTICIPATED_SHOWS:
          await this.anticipatedShowsPipeline.sync();
          break;

        // IMDb backfill pipeline
        case IngestionJob.BACKFILL_IMDB_DISPATCHER:
          await this.backfillImdbPipeline.dispatch();
          break;
        // Note: BACKFILL_IMDB_ITEM and BACKFILL_ALT_TITLES_ITEM are handled
        // by BackfillWorker on the dedicated backfill queue (higher throughput).

        // Alternative titles backfill dispatcher (stays here — single job)
        case IngestionJob.BACKFILL_ALT_TITLES_DISPATCHER:
          await this.backfillAltTitlesPipeline.dispatch();
          break;

        case IngestionJob.BACKFILL_EPISODE_DETAILS_DISPATCHER:
          await this.backfillEpisodeDetailsPipeline.dispatch();
          break;

        case IngestionJob.SYNC_TMDB_CHANGES:
          await this.refreshEpisodeTextsPipeline.dispatch();
          break;

        case IngestionJob.BACKFILL_TITLE_CREDITS_DISPATCHER:
          await this.titleCreditsBackfillPipeline.dispatch();
          break;

        case IngestionJob.BACKFILL_TITLE_STILLS_DISPATCHER:
          await this.titleStillsBackfillPipeline.dispatch();
          break;

        case IngestionJob.ALIGN_SHOW_EPISODES_DISPATCHER:
          await this.alignShowEpisodesPipeline.dispatch();
          break;

        case IngestionJob.ALIGN_SHOW_EPISODES_ITEM:
          await this.alignShowEpisodesPipeline.processItem({
            showId: job.data.showId!,
            tmdbId: job.data.tmdbId!,
          });
          break;

        case IngestionJob.BACKFILL_EPISODE_ORIGINAL_TITLES_DISPATCHER:
          await this.backfillEpisodeOriginalTitlesPipeline.dispatch();
          break;

        case IngestionJob.BACKFILL_EPISODE_ORIGINAL_TITLES_ITEM:
          await this.backfillEpisodeOriginalTitlesPipeline.processItem({
            showId: job.data.showId!,
            tmdbId: job.data.tmdbId!,
            imdbId: job.data.imdbId ?? null,
            titles: job.data.titles ?? [],
            firstAirYear: job.data.firstAirYear ?? null,
            originalLanguage: job.data.originalLanguage ?? null,
          });
          break;

        case IngestionJob.BACKFILL_ENGLISH_TITLES_DISPATCHER:
          await this.backfillEnglishTitlesPipeline.dispatch();
          break;

        case IngestionJob.BACKFILL_ENGLISH_TITLES_ITEM:
          await this.backfillEnglishTitlesPipeline.processItem({
            mediaItemId: job.data.mediaItemId!,
            tmdbId: job.data.tmdbId!,
            type: job.data.type!,
          });
          break;

        // MDBList RT ratings backfill dispatcher (item jobs run on RatingsBackfillWorker)
        case IngestionJob.BACKFILL_MDBLIST_RATINGS_DISPATCHER:
          await this.backfillMdblistRatingsPipeline.dispatch();
          break;

        case IngestionJob.SYNC_FOLLOWED_PEOPLE:
          await this.followedPeopleSync.dispatch();
          break;

        case IngestionJob.CLEANUP_PERSON_CREDITS:
          await this.personCreditsCleanup.evictUnfollowed();
          await this.personStubCleanup.deleteStubsCoveredByCredits();
          break;

        case IngestionJob.CHECK_OVERRIDES_DRIFT:
          await this.overrideDrift.healAll();
          break;

        case IngestionJob.CLEAN_UNUSED_IMAGES:
          await this.unusedImages.clean();
          break;

        default:
          this.logger.warn(`[job:${jid}] Unknown job type: ${job.name}`);
      }
    } catch (error) {
      const err = toError(error);
      this.logger.error(`[job:${jid}] Failed: ${err.message}`, err.stack);
      throw error;
    }
  }
}
