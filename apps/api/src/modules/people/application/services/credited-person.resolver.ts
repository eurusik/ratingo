import { Inject, Injectable } from '@nestjs/common';

import { type PersonStub } from '@/modules/people/domain/entities/person';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
} from '@/modules/people/domain/repositories/person.repository.interface';
import {
  type ITitleCreditsRepository,
  TITLE_CREDITS_REPOSITORY,
} from '@/modules/people/domain/repositories/title-credits.repository.interface';

@Injectable()
export class CreditedPersonResolver {
  constructor(
    @Inject(PERSON_REPOSITORY)
    private readonly people: Pick<IPersonRepository, 'findByTmdbId' | 'upsertStubs'>,
    @Inject(TITLE_CREDITS_REPOSITORY)
    private readonly titleCredits: Pick<ITitleCreditsRepository, 'findCreditedIdentity'>,
  ) {}

  findIdentity(tmdbId: number): Promise<PersonStub | null> {
    return this.titleCredits.findCreditedIdentity(tmdbId);
  }

  async findIdentityWithoutRow(tmdbId: number): Promise<PersonStub | null> {
    return (await this.people.findByTmdbId(tmdbId)) === null ? this.findIdentity(tmdbId) : null;
  }

  async storeIdentityRow(tmdbId: number): Promise<boolean> {
    const identity = await this.findIdentity(tmdbId);
    if (identity === null) {
      return false;
    }
    await this.people.upsertStubs([identity]);
    return true;
  }
}
