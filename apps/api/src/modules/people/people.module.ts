import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import IORedis from 'ioredis';

import { buildRedisConnectionOptions } from '@/common/infrastructure/redis/redis-connection';
import { RequestVisitorResolver } from '@/common/request/request-visitor.resolver';
import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import peopleDocsConfig from '@/config/people-docs.config';
import peopleStubsConfig from '@/config/people-stubs.config';
import { DatabaseModule } from '@/database/database.module';
import { EntityDocsModule } from '@/modules/entity-docs/public';
import {
  BACKFILL_QUEUE,
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
  USER_NOTIFICATIONS_QUEUE,
} from '@/modules/shared/contracts';

import { TmdbModule } from '../tmdb/tmdb.module';

import { TitleCreditsStubListener } from './application/listeners/title-credits-stub.listener';
import { TitleWorkEventsListener } from './application/listeners/title-work-events.listener';
import { CreditedPersonResolver } from './application/services/credited-person.resolver';
import { FollowedPeopleSyncService } from './application/services/followed-people-sync.service';
import { KnownPeopleService } from './application/services/known-people.service';
import { PersonBiographyService } from './application/services/person-biography.service';
import { PersonCreditsCleanupService } from './application/services/person-credits-cleanup.service';
import {
  PERSON_DOC_SHADOW_RANDOM,
  PersonDocShadowService,
} from './application/services/person-doc-shadow.service';
import { PersonDocumentBackfillService } from './application/services/person-document-backfill.service';
import { PersonDocumentBackfillStarter } from './application/services/person-document-backfill.starter';
import { PersonEnrichmentService } from './application/services/person-enrichment.service';
import { PersonEventFeedService } from './application/services/person-event-feed.service';
import { PersonFilmographyReader } from './application/services/person-filmography.reader';
import { PersonFollowService } from './application/services/person-follow.service';
import { PersonPageService } from './application/services/person-page.service';
import { PersonProgressService } from './application/services/person-progress.service';
import { PersonStubBackfillStarter } from './application/services/person-stub-backfill.starter';
import { PersonStubCleanupService } from './application/services/person-stub-cleanup.service';
import { PersonStubShadowService } from './application/services/person-stub-shadow.service';
import { PersonStubService } from './application/services/person-stub.service';
import { PersonSyncService } from './application/services/person-sync.service';
import { PersonWorkEventService } from './application/services/person-work-event.service';
import { PERSON_CLIENT_SYNC_BUDGET_PORT } from './domain/ports/person-client-sync-budget.port';
import { PERSON_DOCUMENT_METRICS_PORT } from './domain/ports/person-document-metrics.port';
import { PERSON_ENRICHMENT_METRICS_PORT } from './domain/ports/person-enrichment-metrics.port';
import { PERSON_ENRICHMENT_PORT } from './domain/ports/person-enrichment.port';
import { PERSON_JOB_QUEUE_PORT } from './domain/ports/person-job-queue.port';
import { PERSON_METADATA_PORT } from './domain/ports/person-metadata.port';
import { PERSON_STUB_METRICS_PORT } from './domain/ports/person-stub-metrics.port';
import { PERSON_SYNC_QUEUE_PORT } from './domain/ports/person-sync-queue.port';
import { PERSON_TMDB_BUDGET_PORT } from './domain/ports/person-tmdb-budget.port';
import { PERSON_WORK_NOTIFIER_PORT } from './domain/ports/person-work-notifier.port';
import { TITLE_IMPORT_PORT } from './domain/ports/title-import.port';
import { WIKI_BIOGRAPHY_PORT } from './domain/ports/wiki-biography.port';
import { KNOWN_PEOPLE_REPOSITORY } from './domain/repositories/known-people.repository.interface';
import { PERSON_CATALOG_FACTS_REPOSITORY } from './domain/repositories/person-catalog-facts.repository.interface';
import { PERSON_CREDIT_REPOSITORY } from './domain/repositories/person-credit.repository.interface';
import { PERSON_DOCUMENT_REPOSITORY } from './domain/repositories/person-document.repository.interface';
import { PERSON_EVENT_FEED_REPOSITORY } from './domain/repositories/person-event-feed.repository.interface';
import { PERSON_FOLLOW_REPOSITORY } from './domain/repositories/person-follow.repository.interface';
import { PERSON_LIBRARY_REPOSITORY } from './domain/repositories/person-library.repository.interface';
import { PERSON_READ_REPOSITORY } from './domain/repositories/person-read.repository.interface';
import { PERSON_WORK_EVENT_REPOSITORY } from './domain/repositories/person-work-event.repository.interface';
import { PERSON_REPOSITORY } from './domain/repositories/person.repository.interface';
import { TITLE_CREDITS_REPOSITORY } from './domain/repositories/title-credits.repository.interface';
import { BullMqPersonJobsAdapter } from './infrastructure/adapters/bullmq-person-jobs.adapter';
import {
  BullMqPersonWorkNotifierAdapter,
  NOTIFY_PERSON_WORK_JOB_OPTIONS,
} from './infrastructure/adapters/bullmq-person-work-notifier.adapter';
import { BullMqTitleImportAdapter } from './infrastructure/adapters/bullmq-title-import.adapter';
import { RedisPersonClientSyncBudgetAdapter } from './infrastructure/adapters/redis-person-client-sync-budget.adapter';
import {
  PERSON_TMDB_BUDGET_COMMAND_TIMEOUT_MS,
  PERSON_TMDB_BUDGET_REDIS_CLIENT,
  RedisPersonTmdbBudgetAdapter,
} from './infrastructure/adapters/redis-person-tmdb-budget.adapter';
import { TmdbPersonMetadataAdapter } from './infrastructure/adapters/tmdb-person-metadata.adapter';
import { WikipediaBiographyAdapter } from './infrastructure/adapters/wikipedia/wikipedia-biography.adapter';
import { OtelPersonDocumentMetricsAdapter } from './infrastructure/metrics/otel-person-document-metrics.adapter';
import { OtelPersonEnrichmentMetricsAdapter } from './infrastructure/metrics/otel-person-enrichment-metrics.adapter';
import { OtelPersonStubMetricsAdapter } from './infrastructure/metrics/otel-person-stub-metrics.adapter';
import { CreditedIdentityQuery } from './infrastructure/queries/credited-identity.query';
import { KnownPeopleQuery } from './infrastructure/queries/known-people.query';
import { PersonCatalogFactsQuery } from './infrastructure/queries/person-catalog-facts.query';
import { PersonCreditsQuery } from './infrastructure/queries/person-credits.query';
import { PersonGroupsQuery } from './infrastructure/queries/person-groups.query';
import { PersonHighlightsQuery } from './infrastructure/queries/person-highlights.query';
import { PersonProfileQuery } from './infrastructure/queries/person-profile.query';
import { StubCleanupQuery } from './infrastructure/queries/stub-cleanup.query';
import { DrizzleKnownPeopleRepository } from './infrastructure/repositories/drizzle-known-people.repository';
import { DrizzlePersonCatalogFactsRepository } from './infrastructure/repositories/drizzle-person-catalog-facts.repository';
import { DrizzlePersonCreditRepository } from './infrastructure/repositories/drizzle-person-credit.repository';
import { DrizzlePersonEventFeedRepository } from './infrastructure/repositories/drizzle-person-event-feed.repository';
import { DrizzlePersonFollowRepository } from './infrastructure/repositories/drizzle-person-follow.repository';
import { DrizzlePersonLibraryRepository } from './infrastructure/repositories/drizzle-person-library.repository';
import { DrizzlePersonReadRepository } from './infrastructure/repositories/drizzle-person-read.repository';
import { DrizzlePersonWorkEventRepository } from './infrastructure/repositories/drizzle-person-work-event.repository';
import { DrizzlePersonRepository } from './infrastructure/repositories/drizzle-person.repository';
import { DrizzleTitleCreditsRepository } from './infrastructure/repositories/drizzle-title-credits.repository';
import { EntityDocsPersonDocumentRepository } from './infrastructure/repositories/entity-docs-person-document.repository';
import { MeKnownPeopleController } from './presentation/controllers/me-known-people.controller';
import { MePeopleEventsController } from './presentation/controllers/me-people-events.controller';
import { MePeopleController } from './presentation/controllers/me-people.controller';
import { PeopleController } from './presentation/controllers/people.controller';

@Module({
  controllers: apiOnly(
    PeopleController,
    MePeopleController,
    MePeopleEventsController,
    MeKnownPeopleController,
  ),
  imports: [
    DatabaseModule,
    TmdbModule,
    EntityDocsModule,
    ConfigModule.forFeature(peopleDocsConfig),
    ConfigModule.forFeature(peopleStubsConfig),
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
    BullModule.registerQueue({
      name: USER_NOTIFICATIONS_QUEUE,
      defaultJobOptions: NOTIFY_PERSON_WORK_JOB_OPTIONS,
    }),
  ],
  providers: [
    { provide: PERSON_REPOSITORY, useClass: DrizzlePersonRepository },
    { provide: PERSON_CREDIT_REPOSITORY, useClass: DrizzlePersonCreditRepository },
    { provide: PERSON_DOCUMENT_REPOSITORY, useClass: EntityDocsPersonDocumentRepository },
    { provide: PERSON_DOCUMENT_METRICS_PORT, useClass: OtelPersonDocumentMetricsAdapter },
    PersonDocumentBackfillService,
    CreditedIdentityQuery,
    StubCleanupQuery,
    { provide: TITLE_CREDITS_REPOSITORY, useClass: DrizzleTitleCreditsRepository },
    { provide: PERSON_METADATA_PORT, useClass: TmdbPersonMetadataAdapter },
    { provide: WIKI_BIOGRAPHY_PORT, useClass: WikipediaBiographyAdapter },
    PersonBiographyService,
    BullMqPersonJobsAdapter,
    { provide: PERSON_SYNC_QUEUE_PORT, useExisting: BullMqPersonJobsAdapter },
    { provide: PERSON_JOB_QUEUE_PORT, useExisting: BullMqPersonJobsAdapter },
    PersonSyncService,
    ...apiOnly(RequestVisitorResolver),
    {
      provide: PERSON_TMDB_BUDGET_REDIS_CLIENT,
      useFactory: (config: ConfigService) =>
        new IORedis({
          ...buildRedisConnectionOptions(config),
          commandTimeout: PERSON_TMDB_BUDGET_COMMAND_TIMEOUT_MS,
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
        }),
      inject: [ConfigService],
    },
    { provide: PERSON_TMDB_BUDGET_PORT, useClass: RedisPersonTmdbBudgetAdapter },
    {
      provide: PERSON_CLIENT_SYNC_BUDGET_PORT,
      useClass: RedisPersonClientSyncBudgetAdapter,
    },
    { provide: PERSON_ENRICHMENT_METRICS_PORT, useClass: OtelPersonEnrichmentMetricsAdapter },
    PersonEnrichmentService,
    { provide: PERSON_ENRICHMENT_PORT, useExisting: PersonEnrichmentService },
    PersonStubService,
    FollowedPeopleSyncService,
    PersonCreditsCleanupService,
    PersonStubCleanupService,
    TitleCreditsStubListener,
    { provide: PERSON_WORK_EVENT_REPOSITORY, useClass: DrizzlePersonWorkEventRepository },
    { provide: TITLE_IMPORT_PORT, useClass: BullMqTitleImportAdapter },
    { provide: PERSON_WORK_NOTIFIER_PORT, useClass: BullMqPersonWorkNotifierAdapter },
    PersonWorkEventService,
    TitleWorkEventsListener,
    { provide: PERSON_EVENT_FEED_REPOSITORY, useClass: DrizzlePersonEventFeedRepository },
    PersonEventFeedService,
    ...workerOnly(PersonStubBackfillStarter, PersonDocumentBackfillStarter),
    PersonProfileQuery,
    PersonGroupsQuery,
    PersonCreditsQuery,
    PersonHighlightsQuery,
    { provide: PERSON_READ_REPOSITORY, useClass: DrizzlePersonReadRepository },
    PersonCatalogFactsQuery,
    { provide: PERSON_CATALOG_FACTS_REPOSITORY, useClass: DrizzlePersonCatalogFactsRepository },
    PersonFilmographyReader,
    { provide: PERSON_DOC_SHADOW_RANDOM, useValue: Math.random },
    PersonDocShadowService,
    { provide: PERSON_STUB_METRICS_PORT, useClass: OtelPersonStubMetricsAdapter },
    PersonStubShadowService,
    CreditedPersonResolver,
    PersonPageService,
    PersonFollowService,
    PersonProgressService,
    { provide: PERSON_FOLLOW_REPOSITORY, useClass: DrizzlePersonFollowRepository },
    { provide: PERSON_LIBRARY_REPOSITORY, useClass: DrizzlePersonLibraryRepository },
    KnownPeopleQuery,
    { provide: KNOWN_PEOPLE_REPOSITORY, useClass: DrizzleKnownPeopleRepository },
    KnownPeopleService,
  ],
  exports: [
    PERSON_REPOSITORY,
    PERSON_CREDIT_REPOSITORY,
    PERSON_ENRICHMENT_PORT,
    PERSON_SYNC_QUEUE_PORT,
    PersonSyncService,
    PersonStubService,
    FollowedPeopleSyncService,
    PersonCreditsCleanupService,
    PersonStubCleanupService,
    PersonDocumentBackfillService,
    PersonFollowService,
    PersonProgressService,
  ],
})
export class PeopleModule {}
