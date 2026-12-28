import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import fixesConfig from '@/config/fixes.config';

import {
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
  SOURCE_WRITES_PORT,
} from '../shared/contracts';
import { WebPageCacheModule } from '../shared/web-page-cache';

import { ChangedPageService } from './application/services/changed-page.service';
import { DirectFixesService } from './application/services/direct-fixes.service';
import { OverrideDriftService } from './application/services/override-drift.service';
import { RevisionLogService } from './application/services/revision-log.service';
import { OVERRIDE_METRICS_PORT } from './domain/ports/override-metrics.port';
import { TITLE_RESYNC_PORT } from './domain/ports/title-resync.port';
import { FIX_REPOSITORY } from './domain/repositories/fix.repository.interface';
import { OVERRIDE_REPOSITORY } from './domain/repositories/override.repository.interface';
import { REVISION_LOG_REPOSITORY } from './domain/repositories/revision-log.repository.interface';
import { BullMqTitleResyncAdapter } from './infrastructure/adapters/bullmq-title-resync.adapter';
import { DrizzleSourceWritesAdapter } from './infrastructure/adapters/drizzle-source-writes.adapter';
import { OtelOverrideMetricsAdapter } from './infrastructure/metrics/otel-override-metrics.adapter';
import { OverridesGaugeObserver } from './infrastructure/metrics/overrides-gauge.observer';
import { DrizzleFixRepository } from './infrastructure/repositories/drizzle-fix.repository';
import { DrizzleOverrideRepository } from './infrastructure/repositories/drizzle-override.repository';
import { DrizzleRevisionLogRepository } from './infrastructure/repositories/drizzle-revision-log.repository';
import { ModerationController } from './presentation/controllers/moderation.controller';

@Module({
  imports: [
    ConfigModule.forFeature(fixesConfig),
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
      defaultJobOptions: DEFAULT_INGESTION_JOB_OPTIONS,
    }),
    WebPageCacheModule,
  ],
  controllers: apiOnly(ModerationController),
  providers: [
    ...apiOnly(ChangedPageService, DirectFixesService, RevisionLogService),
    OverrideDriftService,
    { provide: OVERRIDE_REPOSITORY, useClass: DrizzleOverrideRepository },
    { provide: FIX_REPOSITORY, useClass: DrizzleFixRepository },
    { provide: REVISION_LOG_REPOSITORY, useClass: DrizzleRevisionLogRepository },
    { provide: OVERRIDE_METRICS_PORT, useClass: OtelOverrideMetricsAdapter },
    { provide: TITLE_RESYNC_PORT, useClass: BullMqTitleResyncAdapter },
    { provide: SOURCE_WRITES_PORT, useClass: DrizzleSourceWritesAdapter },
    ...workerOnly(OverridesGaugeObserver),
  ],
  exports: [SOURCE_WRITES_PORT, OverrideDriftService],
})
export class FixesModule {}
