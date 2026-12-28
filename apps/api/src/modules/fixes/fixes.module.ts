import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { workerOnly } from '@/common/runtime/app-role';
import fixesConfig from '@/config/fixes.config';

import {
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
  SOURCE_WRITES_PORT,
} from '../shared/contracts';

import { OverrideDriftService } from './application/services/override-drift.service';
import { OverridePublishingService } from './application/services/override-publishing.service';
import { OVERRIDE_METRICS_PORT } from './domain/ports/override-metrics.port';
import { TITLE_RESYNC_PORT } from './domain/ports/title-resync.port';
import { OVERRIDE_REPOSITORY } from './domain/repositories/override.repository.interface';
import { BullMqTitleResyncAdapter } from './infrastructure/adapters/bullmq-title-resync.adapter';
import { DrizzleSourceWritesAdapter } from './infrastructure/adapters/drizzle-source-writes.adapter';
import { OtelOverrideMetricsAdapter } from './infrastructure/metrics/otel-override-metrics.adapter';
import { OverridesGaugeObserver } from './infrastructure/metrics/overrides-gauge.observer';
import { DrizzleOverrideRepository } from './infrastructure/repositories/drizzle-override.repository';

@Module({
  imports: [
    ConfigModule.forFeature(fixesConfig),
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
      defaultJobOptions: DEFAULT_INGESTION_JOB_OPTIONS,
    }),
  ],
  providers: [
    OverridePublishingService,
    OverrideDriftService,
    { provide: OVERRIDE_REPOSITORY, useClass: DrizzleOverrideRepository },
    { provide: OVERRIDE_METRICS_PORT, useClass: OtelOverrideMetricsAdapter },
    { provide: TITLE_RESYNC_PORT, useClass: BullMqTitleResyncAdapter },
    { provide: SOURCE_WRITES_PORT, useClass: DrizzleSourceWritesAdapter },
    ...workerOnly(OverridesGaugeObserver),
  ],
  exports: [SOURCE_WRITES_PORT, OverrideDriftService],
})
export class FixesModule {}
