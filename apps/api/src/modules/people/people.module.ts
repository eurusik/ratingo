import { Module } from '@nestjs/common';

import { apiOnly } from '@/common/runtime/app-role';
import { DatabaseModule } from '@/database/database.module';

import { PersonFollowService } from './application/services/person-follow.service';
import { PersonProgressService } from './application/services/person-progress.service';
import { PERSON_FOLLOW_REPOSITORY } from './domain/repositories/person-follow.repository.interface';
import { PERSON_LIBRARY_REPOSITORY } from './domain/repositories/person-library.repository.interface';
import { DrizzlePersonFollowRepository } from './infrastructure/repositories/drizzle-person-follow.repository';
import { DrizzlePersonLibraryRepository } from './infrastructure/repositories/drizzle-person-library.repository';
import { MePeopleController } from './presentation/controllers/me-people.controller';

@Module({
  imports: [DatabaseModule],
  providers: [
    PersonFollowService,
    PersonProgressService,
    { provide: PERSON_FOLLOW_REPOSITORY, useClass: DrizzlePersonFollowRepository },
    { provide: PERSON_LIBRARY_REPOSITORY, useClass: DrizzlePersonLibraryRepository },
  ],
  controllers: apiOnly(MePeopleController),
  exports: [PersonFollowService, PersonProgressService],
})
export class PeopleModule {}
