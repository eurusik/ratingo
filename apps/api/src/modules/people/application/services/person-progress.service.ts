import { Inject, Injectable } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import peopleDocsConfig from '@/config/people-docs.config';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOC_SHADOW_SURFACE,
} from '@/modules/people/domain/constants/person-document.constants';
import { type PersonRef } from '@/modules/people/domain/entities/followed-person';
import {
  type PersonLibraryCredit,
  type PersonProgress,
} from '@/modules/people/domain/entities/person-library';
import { computePersonProgress } from '@/modules/people/domain/policies/person-progress.policy';
import {
  type IPersonDocumentRepository,
  PERSON_DOCUMENT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-document.repository.interface';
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

import { CreditedPersonResolver } from './credited-person.resolver';
import { PersonDocShadowService } from './person-doc-shadow.service';
import { PersonFilmographyReader } from './person-filmography.reader';

@Injectable()
export class PersonProgressService {
  constructor(
    @Inject(PERSON_FOLLOW_REPOSITORY) private readonly follows: IPersonFollowRepository,
    @Inject(PERSON_LIBRARY_REPOSITORY) private readonly library: IPersonLibraryRepository,
    @Inject(CLOCK_PORT) private readonly clock: IClockPort,
    @Inject(PERSON_DOCUMENT_REPOSITORY) private readonly documents: IPersonDocumentRepository,
    private readonly filmographies: PersonFilmographyReader,
    private readonly shadow: PersonDocShadowService,
    @Inject(peopleDocsConfig.KEY)
    private readonly docsConfig: ConfigType<typeof peopleDocsConfig>,
    private readonly creditedPeople: CreditedPersonResolver,
  ) {}

  async getProgress(userId: string, personTmdbId: number): Promise<PersonProgress> {
    const person = await this.follows.findPersonRef(personTmdbId);
    const today = utcDayOf(this.clock.now());
    if (person === null) {
      return this.progressWithoutRow(personTmdbId, today);
    }
    if (this.docsConfig.readMode === PEOPLE_DOCS_READ_MODE.ON || person.baselineAt === null) {
      const credits =
        (await this.documentCredits(userId, person)) ??
        (await this.library.findCredits(userId, person.personId));
      return computePersonProgress(credits, person.knownForDepartment, today);
    }
    const progress = computePersonProgress(
      await this.library.findCredits(userId, person.personId),
      person.knownForDepartment,
      today,
    );
    this.shadow.compareInBackground({
      surface: PERSON_DOC_SHADOW_SURFACE.PROGRESS,
      tmdbId: personTmdbId,
      fromRows: { ...progress },
      fromDocument: async () => {
        const credits = await this.documentCredits(userId, person);
        return credits === null
          ? null
          : { ...computePersonProgress(credits, person.knownForDepartment, today) };
      },
    });
    return progress;
  }

  private async progressWithoutRow(personTmdbId: number, today: string): Promise<PersonProgress> {
    if ((await this.creditedPeople.findIdentityWithoutRow(personTmdbId)) === null) {
      throw new PersonNotFoundException(personTmdbId);
    }
    return computePersonProgress([], null, today);
  }

  private async documentCredits(
    userId: string,
    person: PersonRef,
  ): Promise<PersonLibraryCredit[] | null> {
    const stored = await this.documents.find(person.tmdbId);
    return stored === null ? null : this.filmographies.libraryCreditsOf(stored, userId);
  }
}
