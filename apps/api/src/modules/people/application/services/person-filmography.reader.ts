import { Inject, Injectable } from '@nestjs/common';

import { type Person } from '@/modules/people/domain/entities/person';
import { type StoredPersonDocument } from '@/modules/people/domain/entities/person-document';
import { type PersonLibraryCredit } from '@/modules/people/domain/entities/person-library';
import { isUnsavedPerson } from '@/modules/people/domain/policies/credited-person.policy';
import {
  comingUpOf,
  knownForOf,
  personCreditViewsOf,
  personLibraryCreditsOf,
  sliceCredits,
  summarizeCreditGroups,
} from '@/modules/people/domain/policies/person-filmography.policy';
import {
  type IPersonCatalogFactsRepository,
  PERSON_CATALOG_FACTS_REPOSITORY,
} from '@/modules/people/domain/repositories/person-catalog-facts.repository.interface';
import {
  type IPersonReadRepository,
  PERSON_READ_REPOSITORY,
} from '@/modules/people/domain/repositories/person-read.repository.interface';
import { type PersonFilmography } from '@/modules/people/domain/types/person-read.types';

const EMPTY_FILMOGRAPHY: PersonFilmography = {
  listGroupSummaries: () => Promise.resolve([]),
  listCredits: () => Promise.resolve({ items: [], hasMore: false }),
  listComingUp: () => Promise.resolve([]),
  listKnownFor: () => Promise.resolve([]),
};

@Injectable()
export class PersonFilmographyReader {
  constructor(
    @Inject(PERSON_READ_REPOSITORY)
    private readonly rows: IPersonReadRepository,
    @Inject(PERSON_CATALOG_FACTS_REPOSITORY)
    private readonly catalog: IPersonCatalogFactsRepository,
  ) {}

  fromRows(person: Pick<Person, 'id'>, today: string): PersonFilmography {
    if (isUnsavedPerson(person)) {
      return EMPTY_FILMOGRAPHY;
    }
    const personId = person.id;
    return {
      listGroupSummaries: () => this.rows.listGroupSummaries(personId, today),
      listCredits: (filter) => this.rows.listCredits(personId, filter, today),
      listComingUp: () => this.rows.listComingUp(personId, today),
      listKnownFor: () => this.rows.listKnownFor(personId, today),
    };
  }

  async fromDocument(stored: StoredPersonDocument, today: string): Promise<PersonFilmography> {
    const { credits } = stored.document;
    const views = personCreditViewsOf(credits, await this.catalog.findTitles(credits), today);
    return {
      listGroupSummaries: () => Promise.resolve(summarizeCreditGroups(views)),
      listCredits: (filter) => Promise.resolve(sliceCredits(views, filter)),
      listComingUp: () => Promise.resolve(comingUpOf(views)),
      listKnownFor: () => Promise.resolve(knownForOf(views)),
    };
  }

  async libraryCreditsOf(
    stored: StoredPersonDocument,
    userId: string,
  ): Promise<PersonLibraryCredit[]> {
    const { credits } = stored.document;
    return personLibraryCreditsOf(credits, await this.catalog.findLibraryTitles(credits, userId));
  }
}
