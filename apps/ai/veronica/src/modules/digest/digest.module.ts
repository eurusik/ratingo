import { Logger, Module } from '@nestjs/common';

import { PrometheusMetricsAdapter } from '@ratingo/ai-ops-tools';

import {
  GRAFANA_CONFIG,
  PRODUCT_STATS_CONFIG,
  type GrafanaConfig,
  type ProductStatsConfig,
} from '../../config/config.constants';

import { ApiKeysCollector } from './application/collectors/api-keys.collector';
import { BackupCollector } from './application/collectors/backup.collector';
import { HttpErrorsCollector } from './application/collectors/http-errors.collector';
import { InfraCollector } from './application/collectors/infra.collector';
import { EpisodesCollector } from './application/collectors/episodes.collector';
import { ProductCollector } from './application/collectors/product.collector';
import { QueuesCollector } from './application/collectors/queues.collector';
import { SiteCollector } from './application/collectors/site.collector';
import { SchedulerCollector } from './application/collectors/scheduler.collector';
import { DigestComposeService } from './application/services/digest-compose.service';
import { DigestTextService } from './application/services/digest-text.service';
import { SnapshotService } from './application/services/snapshot.service';
import { DIGEST_RENDERER_PORT } from './domain/ports/digest-renderer.port';
import { METRICS_PORT } from './domain/ports/metrics.port';
import { EPISODE_ALIGNMENT_STATS_PORT } from './domain/ports/episode-alignment-stats.port';
import { PRODUCT_SERIES_PORT } from './domain/ports/product-series.port';
import { PRODUCT_STATS_PORT } from './domain/ports/product-stats.port';
import { PostgresProductStatsAdapter } from './infrastructure/adapters/postgres.product-stats-adapter';
import { PostgresEpisodeAlignmentAdapter } from './infrastructure/adapters/postgres.episode-alignment-adapter';
import { StubEpisodeAlignmentAdapter } from './infrastructure/adapters/stub.episode-alignment-adapter';
import { StubProductStatsAdapter } from './infrastructure/adapters/stub.product-stats-adapter';
import { TelegramDigestTemplate } from './infrastructure/templates/telegram-digest.template';

@Module({
  providers: [
    {
      provide: METRICS_PORT,
      inject: [GRAFANA_CONFIG],
      useFactory: (config: GrafanaConfig) =>
        new PrometheusMetricsAdapter(config, fetch, {
          logger: new Logger(PrometheusMetricsAdapter.name),
        }),
    },
    {
      provide: PRODUCT_STATS_PORT,
      inject: [PRODUCT_STATS_CONFIG],
      useFactory: (config: ProductStatsConfig) =>
        config.readerDatabaseUrl === undefined
          ? new StubProductStatsAdapter()
          : PostgresProductStatsAdapter.connect(config.readerDatabaseUrl),
    },
    { provide: PRODUCT_SERIES_PORT, useExisting: PRODUCT_STATS_PORT },
    {
      provide: EPISODE_ALIGNMENT_STATS_PORT,
      inject: [PRODUCT_STATS_CONFIG],
      useFactory: (config: ProductStatsConfig) =>
        config.readerDatabaseUrl === undefined
          ? new StubEpisodeAlignmentAdapter()
          : PostgresEpisodeAlignmentAdapter.connect(config.readerDatabaseUrl),
    },
    { provide: DIGEST_RENDERER_PORT, useClass: TelegramDigestTemplate },
    ProductCollector,
    EpisodesCollector,
    SiteCollector,
    QueuesCollector,
    ApiKeysCollector,
    HttpErrorsCollector,
    BackupCollector,
    InfraCollector,
    SchedulerCollector,
    SnapshotService,
    DigestTextService,
    DigestComposeService,
  ],
  exports: [DigestComposeService, METRICS_PORT, PRODUCT_SERIES_PORT],
})
export class DigestModule {}
