import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { apiOnly, workerOnly } from '@/common/runtime/app-role';

import { CatalogModule } from '../catalog/catalog.module';
import { DropOffAnalyzerModule } from '../shared/drop-off-analyzer/drop-off-analyzer.module';
import { ScoreCalculatorModule } from '../shared/score-calculator/score-calculator.module';
import { TraktModule } from '../trakt/trakt.module';

import { CommunityRatingChangedListener } from './application/listeners/community-rating-changed.listener';
import {
  DropOffService,
  ScoreRecalculationService,
  StatsBackfillService,
  StatsQueryService,
  TrendingSyncService,
} from './application/services';
import { CommunityRatingService } from './application/services/community-rating.service';
import { StatsWorker } from './application/workers/stats.worker';
import { COMMUNITY_RATING_REPOSITORY } from './domain/repositories/community-rating.repository.interface';
import { STATS_REPOSITORY } from './domain/repositories/stats.repository.interface';
import { DrizzleCommunityRatingRepository } from './infrastructure/repositories/drizzle-community-rating.repository';
import { DrizzleStatsRepository } from './infrastructure/repositories/drizzle-stats.repository';
import { StatsController } from './presentation/controllers/stats.controller';
import { STATS_QUEUE } from './stats.constants';

/**
 * Stats module.
 * Handles real-time media statistics like watchers count, trending metrics, and drop-off analysis.
 * Uses BullMQ for background processing of stats sync and analysis jobs.
 */
@Module({
  imports: [
    CatalogModule,
    TraktModule,
    ScoreCalculatorModule,
    DropOffAnalyzerModule,
    BullModule.registerQueue({
      name: STATS_QUEUE,
      defaultJobOptions: {
        removeOnComplete: { age: 3600, count: 1000 }, // Keep max 1000 or 1 hour
        removeOnFail: { age: 86400, count: 500 }, // Keep max 500 or 24 hours
      },
    }),
  ],
  controllers: apiOnly(StatsController),
  providers: [
    TrendingSyncService,
    ScoreRecalculationService,
    StatsBackfillService,
    StatsQueryService,
    DropOffService,
    CommunityRatingService,
    CommunityRatingChangedListener,
    ...workerOnly(StatsWorker),
    {
      provide: STATS_REPOSITORY,
      useClass: DrizzleStatsRepository,
    },
    {
      provide: COMMUNITY_RATING_REPOSITORY,
      useClass: DrizzleCommunityRatingRepository,
    },
  ],
  exports: [TrendingSyncService, StatsQueryService, DropOffService, STATS_REPOSITORY],
})
export class StatsModule {}
