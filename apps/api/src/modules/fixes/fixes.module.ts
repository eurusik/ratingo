import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import fixesConfig from '@/config/fixes.config';
import mediaUploadsConfig, { type MediaUploadsConfig } from '@/config/media-uploads.config';
import youtubeConfig from '@/config/youtube.config';

import { CatalogPolicyModule } from '../catalog-policy/catalog-policy.module';
import { EntityDocsModule } from '../entity-docs/public';
import {
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
  SOURCE_WRITES_PORT,
  TITLE_REFRESH_JOB_OPTIONS,
  TITLE_REFRESH_QUEUE,
} from '../shared/contracts';
import { ModerationRolesModule } from '../shared/moderation-roles';
import { WebPageCacheModule } from '../shared/web-page-cache';
import { TmdbModule } from '../tmdb/tmdb.module';
import { UserActionsModule } from '../user-actions/user-actions.module';

import { ChangedPageService } from './application/services/changed-page.service';
import { DirectFixesService } from './application/services/direct-fixes.service';
import { ImageUploadsService } from './application/services/image-uploads.service';
import { OverrideDriftService } from './application/services/override-drift.service';
import { OwnImagesService } from './application/services/own-images.service';
import { RevisionLogService } from './application/services/revision-log.service';
import { SourceValuesService } from './application/services/source-values.service';
import { StillFixesService } from './application/services/still-fixes.service';
import { TeamService } from './application/services/team.service';
import { TitleImagesService } from './application/services/title-images.service';
import { TitleRefreshService } from './application/services/title-refresh.service';
import { TrailerFixesService } from './application/services/trailer-fixes.service';
import { UnusedImagesService } from './application/services/unused-images.service';
import { IMAGE_PROCESSOR_PORT } from './domain/ports/image-processor.port';
import { IMAGE_STORE_PORT } from './domain/ports/image-store.port';
import { OVERRIDE_METRICS_PORT } from './domain/ports/override-metrics.port';
import { TITLE_IMAGES_PORT } from './domain/ports/title-images.port';
import { TITLE_REFRESH_PORT } from './domain/ports/title-refresh.port';
import { TITLE_RESYNC_PORT } from './domain/ports/title-resync.port';
import { TITLE_STILLS_PORT } from './domain/ports/title-stills.port';
import { VIDEO_LOOKUP_PORT } from './domain/ports/video-lookup.port';
import { FIX_REPOSITORY } from './domain/repositories/fix.repository.interface';
import { IMAGE_UPLOAD_REPOSITORY } from './domain/repositories/image-upload.repository.interface';
import { IMAGE_REPOSITORY } from './domain/repositories/image.repository.interface';
import { OVERRIDE_REPOSITORY } from './domain/repositories/override.repository.interface';
import { REVISION_LOG_REPOSITORY } from './domain/repositories/revision-log.repository.interface';
import { STILL_REPOSITORY } from './domain/repositories/still.repository.interface';
import { TEAM_REPOSITORY } from './domain/repositories/team.repository.interface';
import { TITLE_REPOSITORY } from './domain/repositories/title.repository.interface';
import { TRAILER_REPOSITORY } from './domain/repositories/trailer.repository.interface';
import { BullMqTitleRefreshAdapter } from './infrastructure/adapters/bullmq-title-refresh.adapter';
import { BullMqTitleResyncAdapter } from './infrastructure/adapters/bullmq-title-resync.adapter';
import { DrizzleSourceWritesAdapter } from './infrastructure/adapters/drizzle-source-writes.adapter';
import { createImageStore } from './infrastructure/adapters/image-store.factory';
import { SharpImageProcessorAdapter } from './infrastructure/adapters/sharp-image-processor.adapter';
import { StoredTitleStillsAdapter } from './infrastructure/adapters/stored-title-stills.adapter';
import { TmdbTitleImagesAdapter } from './infrastructure/adapters/tmdb-title-images.adapter';
import { YoutubeOembedAdapter } from './infrastructure/adapters/youtube-oembed.adapter';
import { OtelOverrideMetricsAdapter } from './infrastructure/metrics/otel-override-metrics.adapter';
import { OverridesGaugeObserver } from './infrastructure/metrics/overrides-gauge.observer';
import { DrizzleFixRepository } from './infrastructure/repositories/drizzle-fix.repository';
import { DrizzleImageUploadRepository } from './infrastructure/repositories/drizzle-image-upload.repository';
import { DrizzleImageRepository } from './infrastructure/repositories/drizzle-image.repository';
import { DrizzleOverrideRepository } from './infrastructure/repositories/drizzle-override.repository';
import { DrizzleRevisionLogRepository } from './infrastructure/repositories/drizzle-revision-log.repository';
import { DrizzleStillRepository } from './infrastructure/repositories/drizzle-still.repository';
import { DrizzleTeamRepository } from './infrastructure/repositories/drizzle-team.repository';
import { DrizzleTitleRepository } from './infrastructure/repositories/drizzle-title.repository';
import { DrizzleTrailerRepository } from './infrastructure/repositories/drizzle-trailer.repository';
import { ImageUploadsController } from './presentation/controllers/image-uploads.controller';
import { MediaImagesController } from './presentation/controllers/media-images.controller';
import { ModerationController } from './presentation/controllers/moderation.controller';
import { StillsController } from './presentation/controllers/stills.controller';
import { TeamController } from './presentation/controllers/team.controller';
import { TitleRefreshesController } from './presentation/controllers/title-refreshes.controller';
import { TrailersController } from './presentation/controllers/trailers.controller';
import { WelcomeController } from './presentation/controllers/welcome.controller';

@Module({
  imports: [
    ConfigModule.forFeature(fixesConfig),
    ConfigModule.forFeature(mediaUploadsConfig),
    ConfigModule.forFeature(youtubeConfig),
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
      defaultJobOptions: DEFAULT_INGESTION_JOB_OPTIONS,
    }),
    BullModule.registerQueue({
      name: TITLE_REFRESH_QUEUE,
      defaultJobOptions: TITLE_REFRESH_JOB_OPTIONS,
    }),
    WebPageCacheModule,
    ModerationRolesModule,
    UserActionsModule,
    TmdbModule,
    CatalogPolicyModule,
    EntityDocsModule,
  ],
  controllers: apiOnly(
    ImageUploadsController,
    MediaImagesController,
    ModerationController,
    StillsController,
    TeamController,
    TitleRefreshesController,
    TrailersController,
    WelcomeController,
  ),
  providers: [
    ...apiOnly(
      ChangedPageService,
      DirectFixesService,
      ImageUploadsService,
      OwnImagesService,
      RevisionLogService,
      StillFixesService,
      TeamService,
      TitleImagesService,
      TitleRefreshService,
      TrailerFixesService,
      { provide: IMAGE_PROCESSOR_PORT, useClass: SharpImageProcessorAdapter },
      { provide: STILL_REPOSITORY, useClass: DrizzleStillRepository },
      { provide: TITLE_STILLS_PORT, useClass: StoredTitleStillsAdapter },
      { provide: TITLE_REPOSITORY, useClass: DrizzleTitleRepository },
      { provide: TITLE_REFRESH_PORT, useClass: BullMqTitleRefreshAdapter },
    ),
    OverrideDriftService,
    SourceValuesService,
    UnusedImagesService,
    {
      provide: IMAGE_STORE_PORT,
      useFactory: (config: MediaUploadsConfig) => createImageStore(config),
      inject: [mediaUploadsConfig.KEY],
    },
    { provide: OVERRIDE_REPOSITORY, useClass: DrizzleOverrideRepository },
    { provide: FIX_REPOSITORY, useClass: DrizzleFixRepository },
    { provide: REVISION_LOG_REPOSITORY, useClass: DrizzleRevisionLogRepository },
    { provide: TEAM_REPOSITORY, useClass: DrizzleTeamRepository },
    { provide: IMAGE_REPOSITORY, useClass: DrizzleImageRepository },
    { provide: IMAGE_UPLOAD_REPOSITORY, useClass: DrizzleImageUploadRepository },
    { provide: TRAILER_REPOSITORY, useClass: DrizzleTrailerRepository },
    { provide: VIDEO_LOOKUP_PORT, useClass: YoutubeOembedAdapter },
    { provide: TITLE_IMAGES_PORT, useClass: TmdbTitleImagesAdapter },
    { provide: OVERRIDE_METRICS_PORT, useClass: OtelOverrideMetricsAdapter },
    { provide: TITLE_RESYNC_PORT, useClass: BullMqTitleResyncAdapter },
    { provide: SOURCE_WRITES_PORT, useClass: DrizzleSourceWritesAdapter },
    ...workerOnly(OverridesGaugeObserver),
  ],
  exports: [SOURCE_WRITES_PORT, OverrideDriftService, SourceValuesService, UnusedImagesService],
})
export class FixesModule {}
