import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { SECONDS_PER_DAY } from '@/common/constants';
import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import fixesConfig from '@/config/fixes.config';
import mdblistConfig from '@/config/mdblist.config';
import omdbConfig from '@/config/omdb.config';
import schedulerConfig from '@/config/scheduler.config';
import tmdbConfig from '@/config/tmdb.config';
import tvmazeConfig from '@/config/tvmaze.config';

import { CatalogModule } from '../catalog/catalog.module';
import { CatalogPolicyModule } from '../catalog-policy/catalog-policy.module';
import { FixesModule } from '../fixes/fixes.module';
import { PeopleModule } from '../people/people.module';
import { ProviderModule } from '../provider/provider.module';
import { ScoreCalculatorModule } from '../shared/score-calculator/score-calculator.module';
import { WebPageCacheModule } from '../shared/web-page-cache';
import { StatsModule } from '../stats/stats.module';
import { TmdbAdapter } from '../tmdb/public';
import { TmdbModule } from '../tmdb/tmdb.module';
import { TraktModule } from '../trakt/trakt.module';
import { UserActionsModule } from '../user-actions/user-actions.module';
import { UserMediaModule } from '../user-media/user-media.module';

import { AlignShowEpisodesPipeline } from './application/pipelines/align-show-episodes.pipeline';
import { AnticipatedShowsPipeline } from './application/pipelines/anticipated-shows.pipeline';
import { BackfillAltTitlesPipeline } from './application/pipelines/backfill-alt-titles.pipeline';
import { BackfillEnglishTitlesPipeline } from './application/pipelines/backfill-english-titles.pipeline';
import { BackfillEpisodeDetailsPipeline } from './application/pipelines/backfill-episode-details.pipeline';
import { BackfillEpisodeOriginalTitlesPipeline } from './application/pipelines/backfill-episode-original-titles.pipeline';
import { BackfillImdbPipeline } from './application/pipelines/backfill-imdb.pipeline';
import { BackfillMdblistRatingsPipeline } from './application/pipelines/backfill-mdblist-ratings.pipeline';
import { NewReleasesPipeline } from './application/pipelines/new-releases.pipeline';
import { NowPlayingPipeline } from './application/pipelines/now-playing.pipeline';
import { RefreshEpisodeTextsPipeline } from './application/pipelines/refresh-episode-texts.pipeline';
import { ReleaseSignalsPipeline } from './application/pipelines/release-signals.pipeline';
import { SnapshotsPipeline } from './application/pipelines/snapshots.pipeline';
import { TitleCreditsBackfillPipeline } from './application/pipelines/title-credits-backfill.pipeline';
import { TitleCreditsRefreshPipeline } from './application/pipelines/title-credits-refresh.pipeline';
import { TitleRefreshPipeline } from './application/pipelines/title-refresh.pipeline';
import { TitleStillsBackfillPipeline } from './application/pipelines/title-stills-backfill.pipeline';
import { TrackedShowsPipeline } from './application/pipelines/tracked-shows.pipeline';
import { TrendingPipeline } from './application/pipelines/trending.pipeline';
import { UpcomingMoviesPipeline } from './application/pipelines/upcoming-movies.pipeline';
import { BulkJobService } from './application/services/bulk-job.service';
import { EnglishTitleService } from './application/services/english-title.service';
import { EpisodeAlignmentService } from './application/services/episode-alignment.service';
import { EpisodeMergeService } from './application/services/episode-merge.service';
import { FirstRunSeedService } from './application/services/first-run-seed.service';
import { IngestionJobStatusService } from './application/services/ingestion-job-status.service';
import { IngestionSchedulerService } from './application/services/ingestion-scheduler.service';
import { MediaPageCacheService } from './application/services/media-page-cache.service';
import { MovieStillsService } from './application/services/movie-stills.service';
import { SeasonLayoutService } from './application/services/season-layout.service';
import { ShowStillsService } from './application/services/show-stills.service';
import { SnapshotRetentionService } from './application/services/snapshot-retention.service';
import { SnapshotsService } from './application/services/snapshots.service';
import { SyncMediaService } from './application/services/sync-media.service';
import { TitleStillsSyncService } from './application/services/title-stills-sync.service';
import { TmdbEpisodeSourcesService } from './application/services/tmdb-episode-sources.service';
import { TrackedSyncService } from './application/services/tracked-sync.service';
import { TvMazeEnrichmentService } from './application/services/tvmaze-enrichment.service';
import { TvMazeScheduleService } from './application/services/tvmaze-schedule.service';
import { BackfillWorker } from './application/workers/backfill.worker';
import { RatingsBackfillWorker } from './application/workers/ratings-backfill.worker';
import { SyncWorker } from './application/workers/sync.worker';
import { TitleCreditsWorker } from './application/workers/title-credits.worker';
import { TitleRefreshWorker } from './application/workers/title-refresh.worker';
import { AGGREGATED_RATINGS_PORT } from './domain/ports/aggregated-ratings.port';
import { EPISODE_ALIGNMENT_METRICS_PORT } from './domain/ports/episode-alignment-metrics.port';
import { EPISODE_SCHEDULE_PORT } from './domain/ports/episode-schedule.port';
import { INGESTION_JOB_STATUS_PORT } from './domain/ports/ingestion-job-status.port';
import { PICTURE_READER_PORT } from './domain/ports/picture-reader.port';
import { SNAPSHOT_RETENTION_METRICS_PORT } from './domain/ports/snapshot-retention-metrics.port';
import { SUPPLEMENTAL_RATINGS_PORT } from './domain/ports/supplemental-ratings.port';
import { TITLE_CREDITS_JOB_QUEUE_PORT } from './domain/ports/title-credits-job-queue.port';
import { TITLE_CREDITS_SOURCE_PORT } from './domain/ports/title-credits-source.port';
import { AIRING_EPISODES_REPOSITORY } from './domain/repositories/airing-episodes.repository.interface';
import { ALT_TITLES_BACKFILL_REPOSITORY } from './domain/repositories/alt-titles-backfill.repository.interface';
import { ANTICIPATED_SHOWS_REPOSITORY } from './domain/repositories/anticipated-shows.repository.interface';
import { ENGLISH_TITLES_REPOSITORY } from './domain/repositories/english-titles.repository.interface';
import { EPISODE_ALIGNMENT_REPOSITORY } from './domain/repositories/episode-alignment.repository.interface';
import { EPISODE_DETAILS_BACKFILL_REPOSITORY } from './domain/repositories/episode-details-backfill.repository.interface';
import { EPISODE_ORIGINAL_TITLES_REPOSITORY } from './domain/repositories/episode-original-titles.repository.interface';
import { IMDB_BACKFILL_REPOSITORY } from './domain/repositories/imdb-backfill.repository.interface';
import { SNAPSHOTS_REPOSITORY } from './domain/repositories/snapshots.repository.interface';
import { SUPPLEMENTAL_RATINGS_BACKFILL_REPOSITORY } from './domain/repositories/supplemental-ratings-backfill.repository.interface';
import { TRACKED_SHOW_REPOSITORY } from './domain/repositories/tracked-show.repository.interface';
import { UPCOMING_MOVIES_REPOSITORY } from './domain/repositories/upcoming-movies.repository.interface';
import { BullMqIngestionJobStatusAdapter } from './infrastructure/adapters/job-status/bullmq-ingestion-job-status.adapter';
import { MdblistAdapter } from './infrastructure/adapters/mdblist/mdblist.adapter';
import { OmdbAdapter } from './infrastructure/adapters/omdb/omdb.adapter';
import { BullMqTitleCreditsJobsAdapter } from './infrastructure/adapters/title-credits/bullmq-title-credits-jobs.adapter';
import { TmdbPictureReaderAdapter } from './infrastructure/adapters/tmdb-pictures/tmdb-picture-reader.adapter';
import { TvMazeAdapter } from './infrastructure/adapters/tvmaze/tvmaze.adapter';
import { AnticipatedShowsGaugeObserver } from './infrastructure/metrics/anticipated-shows-gauge.observer';
import { OtelEpisodeAlignmentMetricsAdapter } from './infrastructure/metrics/otel-episode-alignment-metrics.adapter';
import { OtelSnapshotRetentionMetricsAdapter } from './infrastructure/metrics/otel-snapshot-retention-metrics.adapter';
import { AiringEpisodesRepository } from './infrastructure/repositories/airing-episodes.repository';
import { AltTitlesBackfillRepository } from './infrastructure/repositories/alt-titles-backfill.repository';
import { AnticipatedShowsRepository } from './infrastructure/repositories/anticipated-shows.repository';
import { EnglishTitlesRepository } from './infrastructure/repositories/english-titles.repository';
import { EpisodeAlignmentRepository } from './infrastructure/repositories/episode-alignment.repository';
import { EpisodeDetailsBackfillRepository } from './infrastructure/repositories/episode-details-backfill.repository';
import { EpisodeOriginalTitlesRepository } from './infrastructure/repositories/episode-original-titles.repository';
import { ImdbBackfillRepository } from './infrastructure/repositories/imdb-backfill.repository';
import { SnapshotsRepository } from './infrastructure/repositories/snapshots.repository';
import { SupplementalRatingsBackfillRepository } from './infrastructure/repositories/supplemental-ratings-backfill.repository';
import { TrackedShowRepository } from './infrastructure/repositories/tracked-show.repository';
import { UpcomingMoviesRepository } from './infrastructure/repositories/upcoming-movies.repository';
import {
  BACKFILL_QUEUE,
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
  RATINGS_BACKFILL_QUEUE,
  TITLE_CREDITS_JOB_OPTIONS,
  TITLE_CREDITS_QUEUE,
  TITLE_REFRESH_JOB_OPTIONS,
  TITLE_REFRESH_QUEUE,
} from './ingestion.constants';
import { IngestionController } from './presentation/controllers/ingestion.controller';

/**
 * Ingestion module.
 */
@Module({
  imports: [
    CatalogModule,
    CatalogPolicyModule,
    FixesModule,
    PeopleModule,
    ProviderModule,
    TmdbModule,
    WebPageCacheModule,
    TraktModule,
    StatsModule,
    UserActionsModule,
    UserMediaModule,
    ScoreCalculatorModule,
    ConfigModule.forFeature(fixesConfig),
    ConfigModule.forFeature(omdbConfig),
    ConfigModule.forFeature(mdblistConfig),
    ConfigModule.forFeature(tmdbConfig),
    ConfigModule.forFeature(tvmazeConfig),
    ConfigModule.forFeature(schedulerConfig),
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
      defaultJobOptions: DEFAULT_INGESTION_JOB_OPTIONS,
    }),
    BullModule.registerQueue({
      name: BACKFILL_QUEUE,
      defaultJobOptions: {
        ...DEFAULT_INGESTION_JOB_OPTIONS,
        removeOnComplete: { age: 3600, count: 1000 }, // higher for fast queue observability
      },
    }),
    BullModule.registerQueue({
      name: RATINGS_BACKFILL_QUEUE,
      defaultJobOptions: {
        ...DEFAULT_INGESTION_JOB_OPTIONS,
        // Keep failed jobs longer to diagnose quota/429 issues after overnight drains.
        removeOnFail: { age: SECONDS_PER_DAY, count: 500 },
      },
    }),
    BullModule.registerQueue({
      name: TITLE_CREDITS_QUEUE,
      defaultJobOptions: TITLE_CREDITS_JOB_OPTIONS,
    }),
    BullModule.registerQueue({
      name: TITLE_REFRESH_QUEUE,
      defaultJobOptions: TITLE_REFRESH_JOB_OPTIONS,
    }),
  ],
  controllers: apiOnly(IngestionController),
  providers: [
    // Repository bindings
    {
      provide: SNAPSHOTS_REPOSITORY,
      useClass: SnapshotsRepository,
    },
    {
      provide: SUPPLEMENTAL_RATINGS_BACKFILL_REPOSITORY,
      useClass: SupplementalRatingsBackfillRepository,
    },
    {
      provide: UPCOMING_MOVIES_REPOSITORY,
      useClass: UpcomingMoviesRepository,
    },
    {
      provide: AIRING_EPISODES_REPOSITORY,
      useClass: AiringEpisodesRepository,
    },
    {
      provide: ANTICIPATED_SHOWS_REPOSITORY,
      useClass: AnticipatedShowsRepository,
    },
    {
      provide: ALT_TITLES_BACKFILL_REPOSITORY,
      useClass: AltTitlesBackfillRepository,
    },
    {
      provide: EPISODE_DETAILS_BACKFILL_REPOSITORY,
      useClass: EpisodeDetailsBackfillRepository,
    },
    {
      provide: EPISODE_ALIGNMENT_REPOSITORY,
      useClass: EpisodeAlignmentRepository,
    },
    {
      provide: EPISODE_ALIGNMENT_METRICS_PORT,
      useClass: OtelEpisodeAlignmentMetricsAdapter,
    },
    {
      provide: EPISODE_ORIGINAL_TITLES_REPOSITORY,
      useClass: EpisodeOriginalTitlesRepository,
    },
    {
      provide: ENGLISH_TITLES_REPOSITORY,
      useClass: EnglishTitlesRepository,
    },
    {
      provide: IMDB_BACKFILL_REPOSITORY,
      useClass: ImdbBackfillRepository,
    },
    {
      provide: TRACKED_SHOW_REPOSITORY,
      useClass: TrackedShowRepository,
    },
    {
      provide: TITLE_CREDITS_JOB_QUEUE_PORT,
      useClass: BullMqTitleCreditsJobsAdapter,
    },
    {
      provide: TITLE_CREDITS_SOURCE_PORT,
      useFactory: (tmdb: TmdbAdapter) => tmdb.fullCreditsFetcher,
      inject: [TmdbAdapter],
    },
    {
      provide: INGESTION_JOB_STATUS_PORT,
      useClass: BullMqIngestionJobStatusAdapter,
    },
    MediaPageCacheService,
    {
      provide: AGGREGATED_RATINGS_PORT,
      useClass: OmdbAdapter,
    },
    {
      provide: SUPPLEMENTAL_RATINGS_PORT,
      useClass: MdblistAdapter,
    },
    {
      provide: PICTURE_READER_PORT,
      useClass: TmdbPictureReaderAdapter,
    },
    {
      provide: EPISODE_SCHEDULE_PORT,
      useClass: TvMazeAdapter,
    },
    SeasonLayoutService,
    TvMazeEnrichmentService,
    TvMazeScheduleService,
    EpisodeMergeService,
    TmdbEpisodeSourcesService,
    EpisodeAlignmentService,
    BulkJobService,
    SyncMediaService,
    IngestionJobStatusService,
    TrackedSyncService,
    SnapshotsService,
    SnapshotRetentionService,
    {
      provide: SNAPSHOT_RETENTION_METRICS_PORT,
      useClass: OtelSnapshotRetentionMetricsAdapter,
    },
    ...workerOnly(
      SyncWorker,
      BackfillWorker,
      RatingsBackfillWorker,
      TitleCreditsWorker,
      TitleRefreshWorker,
      IngestionSchedulerService,
      FirstRunSeedService,
      AnticipatedShowsGaugeObserver,
    ),
    // Pipeline classes
    SnapshotsPipeline,
    TrendingPipeline,
    TrackedShowsPipeline,
    ReleaseSignalsPipeline,
    NowPlayingPipeline,
    NewReleasesPipeline,
    UpcomingMoviesPipeline,
    AnticipatedShowsPipeline,
    BackfillImdbPipeline,
    BackfillAltTitlesPipeline,
    BackfillEpisodeDetailsPipeline,
    RefreshEpisodeTextsPipeline,
    AlignShowEpisodesPipeline,
    BackfillEpisodeOriginalTitlesPipeline,
    BackfillEnglishTitlesPipeline,
    EnglishTitleService,
    BackfillMdblistRatingsPipeline,
    TitleCreditsRefreshPipeline,
    TitleStillsBackfillPipeline,
    MovieStillsService,
    TitleStillsSyncService,
    ShowStillsService,
    TitleCreditsBackfillPipeline,
    TitleRefreshPipeline,
  ],
  exports: [SyncMediaService, SnapshotsService],
})
export class IngestionModule {}
