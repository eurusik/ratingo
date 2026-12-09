import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import { DatabaseModule } from '@/database/database.module';
import { BACKFILL_QUEUE, DEFAULT_INGESTION_JOB_OPTIONS } from '@/modules/shared/contracts';

import { TmdbModule } from '../tmdb/tmdb.module';

import { TitleCreditsStubListener } from './application/listeners/title-credits-stub.listener';
import { FollowedPeopleSyncService } from './application/services/followed-people-sync.service';
import { PersonCreditsCleanupService } from './application/services/person-credits-cleanup.service';
import { PersonEnrichmentService } from './application/services/person-enrichment.service';
import { PersonFollowService } from './application/services/person-follow.service';
import { PersonPageService } from './application/services/person-page.service';
import { PersonProgressService } from './application/services/person-progress.service';
import { PersonStubBackfillStarter } from './application/services/person-stub-backfill.starter';
import { PersonStubService } from './application/services/person-stub.service';
import { PersonSyncService } from './application/services/person-sync.service';
import { PERSON_ENRICHMENT_PORT } from './domain/ports/person-enrichment.port';
import { PERSON_JOB_QUEUE_PORT } from './domain/ports/person-job-queue.port';
import { PERSON_METADATA_PORT } from './domain/ports/person-metadata.port';
import { PERSON_SYNC_QUEUE_PORT } from './domain/ports/person-sync-queue.port';
import { PERSON_CREDIT_REPOSITORY } from './domain/repositories/person-credit.repository.interface';
import { PERSON_FOLLOW_REPOSITORY } from './domain/repositories/person-follow.repository.interface';
import { PERSON_LIBRARY_REPOSITORY } from './domain/repositories/person-library.repository.interface';
import { PERSON_READ_REPOSITORY } from './domain/repositories/person-read.repository.interface';
import { PERSON_REPOSITORY } from './domain/repositories/person.repository.interface';
import { TITLE_CREDITS_REPOSITORY } from './domain/repositories/title-credits.repository.interface';
import { BullMqPersonJobsAdapter } from './infrastructure/adapters/bullmq-person-jobs.adapter';
import { TmdbPersonMetadataAdapter } from './infrastructure/adapters/tmdb-person-metadata.adapter';
import { PersonCreditsQuery } from './infrastructure/queries/person-credits.query';
import { PersonGroupsQuery } from './infrastructure/queries/person-groups.query';
import { PersonHighlightsQuery } from './infrastructure/queries/person-highlights.query';
import { PersonProfileQuery } from './infrastructure/queries/person-profile.query';
import { DrizzlePersonCreditRepository } from './infrastructure/repositories/drizzle-person-credit.repository';
import { DrizzlePersonFollowRepository } from './infrastructure/repositories/drizzle-person-follow.repository';
import { DrizzlePersonLibraryRepository } from './infrastructure/repositories/drizzle-person-library.repository';
import { DrizzlePersonReadRepository } from './infrastructure/repositories/drizzle-person-read.repository';
import { DrizzlePersonRepository } from './infrastructure/repositories/drizzle-person.repository';
import { DrizzleTitleCreditsRepository } from './infrastructure/repositories/drizzle-title-credits.repository';
import { MePeopleController } from './presentation/controllers/me-people.controller';
import { PeopleController } from './presentation/controllers/people.controller';

@Module({
  controllers: apiOnly(PeopleController, MePeopleController),
  imports: [
    DatabaseModule,
    TmdbModule,
    BullModule.registerQueue({
      name: BACKFILL_QUEUE,
      defaultJobOptions: {
        ...DEFAULT_INGESTION_JOB_OPTIONS,
        removeOnComplete: { age: 3600, count: 1000 },
      },
    }),
  ],
  providers: [
    { provide: PERSON_REPOSITORY, useClass: DrizzlePersonRepository },
    { provide: PERSON_CREDIT_REPOSITORY, useClass: DrizzlePersonCreditRepository },
    { provide: TITLE_CREDITS_REPOSITORY, useClass: DrizzleTitleCreditsRepository },
    { provide: PERSON_METADATA_PORT, useClass: TmdbPersonMetadataAdapter },
    BullMqPersonJobsAdapter,
    { provide: PERSON_SYNC_QUEUE_PORT, useExisting: BullMqPersonJobsAdapter },
    { provide: PERSON_JOB_QUEUE_PORT, useExisting: BullMqPersonJobsAdapter },
    PersonSyncService,
    PersonEnrichmentService,
    { provide: PERSON_ENRICHMENT_PORT, useExisting: PersonEnrichmentService },
    PersonStubService,
    FollowedPeopleSyncService,
    PersonCreditsCleanupService,
    TitleCreditsStubListener,
    ...workerOnly(PersonStubBackfillStarter),
    PersonProfileQuery,
    PersonGroupsQuery,
    PersonCreditsQuery,
    PersonHighlightsQuery,
    { provide: PERSON_READ_REPOSITORY, useClass: DrizzlePersonReadRepository },
    PersonPageService,
    PersonFollowService,
    PersonProgressService,
    { provide: PERSON_FOLLOW_REPOSITORY, useClass: DrizzlePersonFollowRepository },
    { provide: PERSON_LIBRARY_REPOSITORY, useClass: DrizzlePersonLibraryRepository },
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
    PersonFollowService,
    PersonProgressService,
  ],
})
export class PeopleModule {}
