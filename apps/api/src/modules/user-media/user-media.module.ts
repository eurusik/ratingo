import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import schedulerConfig from '@/config/scheduler.config';
import tmdbConfig from '@/config/tmdb.config';
import { DatabaseModule } from '@/database/database.module';

import {
  BACKFILL_QUEUE,
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
} from '../ingestion/public';
import { CardsModule } from '../shared/cards/cards.module';
import { UserActionsModule } from '../user-actions/user-actions.module';

import { EpisodeProgressService } from './application/episode-progress.service';
import { ImportCompletionService } from './application/import-completion.service';
import { ImportMediaService } from './application/import-media.service';
import { ImportPendingService } from './application/import-pending.service';
import { ImportReviewService } from './application/import-review.service';
import { LinkPendingImportsScheduler } from './application/link-pending-imports.scheduler';
import { LinkPendingImportsService } from './application/link-pending-imports.service';
import { LinkPendingImportsSweeper } from './application/link-pending-imports.sweeper';
import { LinkImportListener } from './application/listeners/link-import.listener';
import { NewEpisodeTransitionListener } from './application/listeners/new-episode-transition.listener';
import { MeListsService } from './application/me-lists.service';
import { ResolveImportDispatcherPipeline } from './application/pipelines/resolve-import-dispatcher.pipeline';
import { ResolveImportItemPipeline } from './application/pipelines/resolve-import-item.pipeline';
import { RewatchesService } from './application/rewatches.service';
import { UpNextService } from './application/up-next.service';
import { UserMediaService } from './application/user-media.service';
import { ViewingsService } from './application/viewings.service';
import { WatchStatsService } from './application/watch-stats.service';
import { IMPORT_PENDING_REPOSITORY } from './domain/constants/import-pending.constants';
import { MEDIA_LOOKUP_PORT } from './domain/constants/import.constants';
import { IMPORT_LINK_METRICS } from './domain/ports/import-link-metrics.port';
import { LINK_PENDING_IMPORTS_SWEEP } from './domain/ports/link-pending-imports-sweep.port';
import { MEDIA_PROGRESS_READER } from './domain/ports/media-progress-reader.port';
import { RATING_SYNC_PORT } from './domain/ports/rating-sync.port';
import { SHOW_STATUS_PORT } from './domain/ports/show-status.port';
import { TMDB_RESOLVER } from './domain/ports/tmdb-resolver.port';
import { UP_NEXT_READER_PORT } from './domain/ports/up-next-reader.port';
import { WATCH_STATS_READER_PORT } from './domain/ports/watch-stats-reader.port';
import { EPISODE_PROGRESS_REPOSITORY } from './domain/repositories/episode-progress.repository.interface';
import { IMPORT_COMPLETION_REPOSITORY } from './domain/repositories/import-completion.repository.interface';
import { IMPORT_REVIEW_REPOSITORY } from './domain/repositories/import-review.repository.interface';
import { REWATCH_REPOSITORY } from './domain/repositories/rewatch.repository.interface';
import { USER_MEDIA_STATE_REPOSITORY } from './domain/repositories/user-media-state.repository.interface';
import { VIEWING_REPOSITORY } from './domain/repositories/viewing.repository.interface';
import { DrizzleMediaLookupAdapter } from './infrastructure/adapters/drizzle-media-lookup.adapter';
import { DrizzleMediaProgressReaderAdapter } from './infrastructure/adapters/drizzle-media-progress-reader.adapter';
import { DrizzleShowStatusAdapter } from './infrastructure/adapters/drizzle-show-status.adapter';
import { OtelImportLinkMetricsAdapter } from './infrastructure/adapters/otel-import-link-metrics.adapter';
import { TmdbResolverAdapter } from './infrastructure/adapters/tmdb-resolver.adapter';
import { DrizzleImportPendingRepository } from './infrastructure/drizzle-import-pending.repository';
import { FavoriteUpdatesQuery } from './infrastructure/queries/favorite-updates.query';
import { ImportReviewQuery } from './infrastructure/queries/import-review.query';
import { UpNextQuery } from './infrastructure/queries/up-next.query';
import { WatchStatsQuery } from './infrastructure/queries/watch-stats.query';
import { DrizzleEpisodeProgressRepository } from './infrastructure/repositories/drizzle-episode-progress.repository';
import { DrizzleImportCompletionRepository } from './infrastructure/repositories/drizzle-import-completion.repository';
import { DrizzleImportReviewRepository } from './infrastructure/repositories/drizzle-import-review.repository';
import { DrizzleRewatchRepository } from './infrastructure/repositories/drizzle-rewatch.repository';
import { DrizzleUserMediaStateRepository } from './infrastructure/repositories/drizzle-user-media-state.repository';
import { DrizzleViewingRepository } from './infrastructure/repositories/drizzle-viewing.repository';
import { EpisodeProgressController } from './presentation/controllers/episode-progress.controller';
import { ImportReviewController } from './presentation/controllers/import-review.controller';
import { MeListsController } from './presentation/controllers/me-lists.controller';
import { RewatchesController } from './presentation/controllers/rewatches.controller';
import { UserMediaController } from './presentation/controllers/user-media.controller';
import { ViewingHistoryController } from './presentation/controllers/viewing-history.controller';
import { ViewingsController } from './presentation/controllers/viewings.controller';
import { WatchStatsController } from './presentation/controllers/watch-stats.controller';

@Module({
  imports: [
    DatabaseModule,
    CardsModule,
    UserActionsModule,
    ConfigModule.forFeature(tmdbConfig),
    ConfigModule.forFeature(schedulerConfig),
    BullModule.registerQueue({
      name: BACKFILL_QUEUE,
      defaultJobOptions: {
        ...DEFAULT_INGESTION_JOB_OPTIONS,
        removeOnComplete: { age: 3600, count: 1000 },
      },
    }),
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
      defaultJobOptions: DEFAULT_INGESTION_JOB_OPTIONS,
    }),
  ],
  providers: [
    UserMediaService,
    MeListsService,
    ViewingsService,
    RewatchesService,
    UpNextService,
    WatchStatsService,
    EpisodeProgressService,
    ImportMediaService,
    ImportPendingService,
    ImportReviewService,
    ImportCompletionService,
    FavoriteUpdatesQuery,
    ImportReviewQuery,
    NewEpisodeTransitionListener,
    LinkImportListener,
    LinkPendingImportsService,
    LinkPendingImportsSweeper,
    ...workerOnly(LinkPendingImportsScheduler),
    ResolveImportDispatcherPipeline,
    ResolveImportItemPipeline,
    {
      provide: IMPORT_LINK_METRICS,
      useClass: OtelImportLinkMetricsAdapter,
    },
    {
      provide: LINK_PENDING_IMPORTS_SWEEP,
      useExisting: LinkPendingImportsSweeper,
    },
    {
      provide: USER_MEDIA_STATE_REPOSITORY,
      useClass: DrizzleUserMediaStateRepository,
    },
    {
      provide: VIEWING_REPOSITORY,
      useClass: DrizzleViewingRepository,
    },
    {
      provide: REWATCH_REPOSITORY,
      useClass: DrizzleRewatchRepository,
    },
    {
      provide: EPISODE_PROGRESS_REPOSITORY,
      useClass: DrizzleEpisodeProgressRepository,
    },
    {
      provide: RATING_SYNC_PORT,
      useExisting: UserMediaService,
    },
    {
      provide: MEDIA_LOOKUP_PORT,
      useClass: DrizzleMediaLookupAdapter,
    },
    {
      provide: IMPORT_PENDING_REPOSITORY,
      useClass: DrizzleImportPendingRepository,
    },
    {
      provide: IMPORT_REVIEW_REPOSITORY,
      useClass: DrizzleImportReviewRepository,
    },
    {
      provide: IMPORT_COMPLETION_REPOSITORY,
      useClass: DrizzleImportCompletionRepository,
    },
    {
      provide: TMDB_RESOLVER,
      useClass: TmdbResolverAdapter,
    },
    {
      provide: SHOW_STATUS_PORT,
      useClass: DrizzleShowStatusAdapter,
    },
    {
      provide: UP_NEXT_READER_PORT,
      useClass: UpNextQuery,
    },
    {
      provide: WATCH_STATS_READER_PORT,
      useClass: WatchStatsQuery,
    },
    {
      provide: MEDIA_PROGRESS_READER,
      useClass: DrizzleMediaProgressReaderAdapter,
    },
  ],
  controllers: apiOnly(
    UserMediaController,
    MeListsController,
    EpisodeProgressController,
    ImportReviewController,
    ViewingsController,
    RewatchesController,
    ViewingHistoryController,
    WatchStatsController,
  ),
  exports: [
    UserMediaService,
    RATING_SYNC_PORT,
    USER_MEDIA_STATE_REPOSITORY,
    EPISODE_PROGRESS_REPOSITORY,
    ImportPendingService,
    ResolveImportDispatcherPipeline,
    ResolveImportItemPipeline,
    LINK_PENDING_IMPORTS_SWEEP,
    IMPORT_PENDING_REPOSITORY,
    TMDB_RESOLVER,
    MEDIA_PROGRESS_READER,
  ],
})
export class UserMediaModule {}
