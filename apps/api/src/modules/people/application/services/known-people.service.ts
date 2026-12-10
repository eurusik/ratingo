import { Inject, Injectable } from '@nestjs/common';

import { type KnownPerson } from '@/modules/people/domain/entities/known-people';
import { pickKnownPeople } from '@/modules/people/domain/policies/known-people.policy';
import {
  KNOWN_PEOPLE_REPOSITORY,
  type IKnownPeopleRepository,
} from '@/modules/people/domain/repositories/known-people.repository.interface';

import { TitleNotFoundException } from '../exceptions/title-not-found.exception';

@Injectable()
export class KnownPeopleService {
  constructor(
    @Inject(KNOWN_PEOPLE_REPOSITORY) private readonly knownPeople: IKnownPeopleRepository,
  ) {}

  async findForTitle(userId: string, mediaItemId: string): Promise<KnownPerson[]> {
    if (!(await this.knownPeople.isReadyTitle(mediaItemId))) {
      throw new TitleNotFoundException(mediaItemId);
    }
    return pickKnownPeople(await this.knownPeople.findMatches(userId, mediaItemId));
  }
}
