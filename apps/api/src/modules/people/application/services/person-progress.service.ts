import { Inject, Injectable } from '@nestjs/common';

import { type PersonProgress } from '@/modules/people/domain/entities/person-library';
import { computePersonProgress } from '@/modules/people/domain/policies/person-progress.policy';
import {
  PERSON_FOLLOW_REPOSITORY,
  type IPersonFollowRepository,
} from '@/modules/people/domain/repositories/person-follow.repository.interface';
import {
  PERSON_LIBRARY_REPOSITORY,
  type IPersonLibraryRepository,
} from '@/modules/people/domain/repositories/person-library.repository.interface';
import { utcDayOf } from '@/modules/people/domain/utils/utc-day';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { PersonNotFoundException } from '../exceptions/person-not-found.exception';

@Injectable()
export class PersonProgressService {
  constructor(
    @Inject(PERSON_FOLLOW_REPOSITORY) private readonly follows: IPersonFollowRepository,
    @Inject(PERSON_LIBRARY_REPOSITORY) private readonly library: IPersonLibraryRepository,
    @Inject(CLOCK_PORT) private readonly clock: IClockPort,
  ) {}

  async getProgress(userId: string, personTmdbId: number): Promise<PersonProgress> {
    const person = await this.follows.findPersonRef(personTmdbId);
    if (person === null) {
      throw new PersonNotFoundException(personTmdbId);
    }
    const credits = await this.library.findCredits(userId, person.personId);
    return computePersonProgress(credits, person.knownForDepartment, utcDayOf(this.clock.now()));
  }
}
