import { Injectable, Logger } from '@nestjs/common';

import { withDbError } from '@/common/utils/db-error.utils';
import { type Person } from '@/modules/people/domain/entities/person';
import { type IPersonReadRepository } from '@/modules/people/domain/repositories/person-read.repository.interface';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
  type PersonCreditView,
  type PersonGroupSummary,
} from '@/modules/people/domain/types/person-read.types';

import { PersonCreditsQuery } from '../queries/person-credits.query';
import { PersonGroupsQuery } from '../queries/person-groups.query';
import { PersonHighlightsQuery } from '../queries/person-highlights.query';
import { PersonProfileQuery } from '../queries/person-profile.query';

@Injectable()
export class DrizzlePersonReadRepository implements IPersonReadRepository {
  private readonly logger = new Logger(DrizzlePersonReadRepository.name);

  constructor(
    private readonly profileQuery: PersonProfileQuery,
    private readonly groupsQuery: PersonGroupsQuery,
    private readonly creditsQuery: PersonCreditsQuery,
    private readonly highlightsQuery: PersonHighlightsQuery,
  ) {}

  findByTmdbId(tmdbId: number): Promise<Person | null> {
    return withDbError(
      'find person by tmdb id',
      this.logger,
      () => this.profileQuery.execute(tmdbId),
      { tmdbId },
    );
  }

  listGroupSummaries(personId: string, today: string): Promise<PersonGroupSummary[]> {
    return withDbError(
      'list person credit groups',
      this.logger,
      () => this.groupsQuery.execute(personId, today),
      { personId },
    );
  }

  listCredits(
    personId: string,
    filter: PersonCreditsFilter,
    today: string,
  ): Promise<PersonCreditsSlice> {
    return withDbError(
      'list person credits',
      this.logger,
      () => this.creditsQuery.execute(personId, filter, today),
      { personId },
    );
  }

  listComingUp(personId: string, today: string): Promise<PersonCreditView[]> {
    return withDbError(
      'list person coming up credits',
      this.logger,
      () => this.highlightsQuery.comingUp(personId, today),
      { personId },
    );
  }

  listKnownFor(personId: string, today: string): Promise<PersonCreditView[]> {
    return withDbError(
      'list person known for credits',
      this.logger,
      () => this.highlightsQuery.knownFor(personId, today),
      { personId },
    );
  }
}
