import { Module } from '@nestjs/common';

import { PersonPageService } from './application/services/person-page.service';
import { PERSON_READ_REPOSITORY } from './domain/repositories/person-read.repository.interface';
import { PersonCreditsQuery } from './infrastructure/queries/person-credits.query';
import { PersonGroupsQuery } from './infrastructure/queries/person-groups.query';
import { PersonHighlightsQuery } from './infrastructure/queries/person-highlights.query';
import { PersonProfileQuery } from './infrastructure/queries/person-profile.query';
import { DrizzlePersonReadRepository } from './infrastructure/repositories/drizzle-person-read.repository';
import { PeopleController } from './presentation/controllers/people.controller';

@Module({
  controllers: [PeopleController],
  providers: [
    PersonProfileQuery,
    PersonGroupsQuery,
    PersonCreditsQuery,
    PersonHighlightsQuery,
    { provide: PERSON_READ_REPOSITORY, useClass: DrizzlePersonReadRepository },
    PersonPageService,
  ],
})
export class PeopleModule {}
