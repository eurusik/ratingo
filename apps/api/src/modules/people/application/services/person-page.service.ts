import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import { type Visitor } from '@/common/types/visitor.types';
import { errorMessage } from '@/common/utils/error.utils';
import peopleDocsConfig from '@/config/people-docs.config';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOC_SHADOW_SURFACE,
} from '@/modules/people/domain/constants/person-document.constants';
import {
  PERSON_PAGE_LIMITS,
  PERSON_CREDITS_SORT,
} from '@/modules/people/domain/constants/person-page.constants';
import { isPersonStub, type Person } from '@/modules/people/domain/entities/person';
import { type StoredPersonDocument } from '@/modules/people/domain/entities/person-document';
import { unsavedPersonOf } from '@/modules/people/domain/policies/credited-person.policy';
import { pickDefaultCreditGroup } from '@/modules/people/domain/policies/default-credit-group.policy';
import { isStoredPageOnlyVisitor } from '@/modules/people/domain/policies/person-refresh.policy';
import {
  PERSON_ENRICHMENT_PORT,
  type IPersonEnrichmentPort,
} from '@/modules/people/domain/ports/person-enrichment.port';
import {
  type IPersonDocumentRepository,
  PERSON_DOCUMENT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-document.repository.interface';
import {
  PERSON_READ_REPOSITORY,
  type IPersonReadRepository,
} from '@/modules/people/domain/repositories/person-read.repository.interface';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
  type PersonCreditView,
  type PersonFilmography,
  type PersonGroupSummary,
} from '@/modules/people/domain/types/person-read.types';
import { utcDayOf } from '@/modules/people/domain/utils/utc-day';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { CreditedPersonResolver } from './credited-person.resolver';
import { PersonDocShadowService } from './person-doc-shadow.service';
import { PersonFilmographyReader } from './person-filmography.reader';
import { PersonStubShadowService } from './person-stub-shadow.service';

const EMPTY_SLICE: PersonCreditsSlice = { items: [], hasMore: false };

export interface PersonPage {
  person: Person;
  groups: PersonGroupSummary[];
  defaultGroup: CreditGroup | null;
  comingUp: PersonCreditView[];
  knownFor: PersonCreditView[];
  credits: PersonCreditsSlice;
}

export type PersonCreditsRequest = Omit<PersonCreditsFilter, 'group'> & { group?: CreditGroup };

export interface PersonCreditsResult extends PersonCreditsSlice {
  group: CreditGroup | null;
  isStub: boolean;
}

interface PersonReadSource {
  person: Person;
  filmography: PersonFilmography;
}

@Injectable()
export class PersonPageService {
  private readonly logger = new Logger(PersonPageService.name);

  constructor(
    @Inject(PERSON_READ_REPOSITORY)
    private readonly people: IPersonReadRepository,
    @Inject(PERSON_ENRICHMENT_PORT)
    private readonly enrichment: IPersonEnrichmentPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @Inject(PERSON_DOCUMENT_REPOSITORY)
    private readonly documents: IPersonDocumentRepository,
    private readonly filmographies: PersonFilmographyReader,
    private readonly shadow: PersonDocShadowService,
    @Inject(peopleDocsConfig.KEY)
    private readonly docsConfig: ConfigType<typeof peopleDocsConfig>,
    private readonly creditedPeople: CreditedPersonResolver,
    private readonly stubShadow: PersonStubShadowService,
  ) {}

  async getPage(tmdbId: number, visitor: Visitor): Promise<PersonPage> {
    const stored = await this.requirePerson(tmdbId);
    this.stubShadow.compareInBackground(stored);
    const today = this.today();
    if (this.readsDocuments()) {
      const source = await this.documentSourceForView(stored, visitor, today);
      return this.buildPage(source.person, source.filmography);
    }
    const person = this.requireServable(
      await this.refreshOrKeep(withRowFreshness(stored), visitor),
    );
    const documentWithoutRows = await this.documentSourceWithoutRows(person, today);
    if (documentWithoutRows !== null) {
      return this.buildPage(documentWithoutRows.person, documentWithoutRows.filmography);
    }
    const page = await this.buildPage(person, this.filmographies.fromRows(person, today));
    this.shadow.compareInBackground({
      surface: PERSON_DOC_SHADOW_SURFACE.PAGE,
      tmdbId,
      fromRows: comparablePage(page),
      fromDocument: async () => {
        const source = await this.documentSource(person, today);
        return source === null
          ? null
          : comparablePage(await this.buildPage(source.person, source.filmography));
      },
    });
    return page;
  }

  async getCredits(tmdbId: number, request: PersonCreditsRequest): Promise<PersonCreditsResult> {
    const person = await this.requirePerson(tmdbId);
    const today = this.today();
    if (this.readsDocuments()) {
      const source = (await this.documentSource(person, today)) ?? this.rowSource(person, today);
      return this.buildCredits(source.person, source.filmography, request);
    }
    const documentWithoutRows = await this.documentSourceWithoutRows(person, today);
    if (documentWithoutRows !== null) {
      return this.buildCredits(
        documentWithoutRows.person,
        documentWithoutRows.filmography,
        request,
      );
    }
    const result = await this.buildCredits(
      person,
      this.filmographies.fromRows(person, today),
      request,
    );
    this.shadow.compareInBackground({
      surface: PERSON_DOC_SHADOW_SURFACE.CREDITS,
      tmdbId,
      fromRows: { ...result },
      fromDocument: async () => {
        const source = await this.documentSource(person, today);
        return source === null
          ? null
          : { ...(await this.buildCredits(source.person, source.filmography, request)) };
      },
    });
    return result;
  }

  private readsDocuments(): boolean {
    return this.docsConfig.readMode === PEOPLE_DOCS_READ_MODE.ON;
  }

  private async documentSourceForView(
    stored: Person,
    visitor: Visitor,
    today: string,
  ): Promise<PersonReadSource> {
    let document = await this.documents.find(stored.tmdbId);
    const viewed = withDocumentFreshness(stored, document);
    const refreshed = this.requireServable(await this.refreshOrKeep(viewed, visitor));
    if (document === null || refreshed !== viewed) {
      document = await this.documents.find(stored.tmdbId);
    }
    if (document === null) {
      return this.rowSource(refreshed, today);
    }
    this.markSeen(document, visitor);
    return this.documentSourceOf(refreshed, document, today);
  }

  private documentSourceWithoutRows(
    person: Person,
    today: string,
  ): Promise<PersonReadSource | null> {
    return person.baselineAt === null ? this.documentSource(person, today) : Promise.resolve(null);
  }

  private async documentSource(person: Person, today: string): Promise<PersonReadSource | null> {
    const document = await this.documents.find(person.tmdbId);
    return document === null ? null : this.documentSourceOf(person, document, today);
  }

  private async documentSourceOf(
    person: Person,
    stored: StoredPersonDocument,
    today: string,
  ): Promise<PersonReadSource> {
    return {
      person: { ...person, ...stored.document.profile },
      filmography: await this.filmographies.fromDocument(stored, today),
    };
  }

  private rowSource(person: Person, today: string): PersonReadSource {
    return { person, filmography: this.filmographies.fromRows(person, today) };
  }

  private async buildPage(person: Person, filmography: PersonFilmography): Promise<PersonPage> {
    const [groups, comingUp, knownFor] = await Promise.all([
      filmography.listGroupSummaries(),
      filmography.listComingUp(),
      filmography.listKnownFor(),
    ]);
    const defaultGroup = pickDefaultCreditGroup(person.knownForDepartment, groups);
    const credits = await this.loadFirstCreditsPage(filmography, defaultGroup);
    return { person, groups, defaultGroup, comingUp, knownFor, credits };
  }

  private async buildCredits(
    person: Person,
    filmography: PersonFilmography,
    request: PersonCreditsRequest,
  ): Promise<PersonCreditsResult> {
    const group =
      request.group ??
      pickDefaultCreditGroup(person.knownForDepartment, await filmography.listGroupSummaries());
    const isStub = isPersonStub(person);
    if (group === null) {
      return { group, isStub, ...EMPTY_SLICE };
    }
    const slice = await filmography.listCredits({ ...request, group });
    return { group, isStub, ...slice };
  }

  private async loadFirstCreditsPage(
    filmography: PersonFilmography,
    group: CreditGroup | null,
  ): Promise<PersonCreditsSlice> {
    if (group === null) {
      return EMPTY_SLICE;
    }
    return filmography.listCredits({
      group,
      upcoming: false,
      sort: PERSON_CREDITS_SORT.NEWEST,
      limit: PERSON_PAGE_LIMITS.CREDITS_DEFAULT,
      offset: 0,
    });
  }

  private markSeen(document: StoredPersonDocument, visitor: Visitor): void {
    if (isStoredPageOnlyVisitor(visitor.kind)) {
      return;
    }
    this.documents.markSeen(document.tmdbId, this.clock.now()).catch((error: unknown) => {
      this.logger.warn({
        message: 'people.doc.mark_seen_failed',
        tmdbId: document.tmdbId,
        reason: errorMessage(error),
      });
    });
  }

  private async refreshOrKeep(stored: Person, visitor: Visitor): Promise<Person> {
    try {
      return await this.enrichment.refreshForView(stored, visitor);
    } catch (error) {
      this.logger.warn({
        message: 'people.page.refresh_failed',
        tmdbId: stored.tmdbId,
        reason: errorMessage(error),
      });
      return stored;
    }
  }

  private async requirePerson(tmdbId: number): Promise<Person> {
    const person = await this.people.findByTmdbId(tmdbId);
    if (person !== null) {
      return this.requireServable(person);
    }
    const identity = await this.creditedPeople.findIdentity(tmdbId);
    if (identity === null) {
      throw this.personNotFound(tmdbId);
    }
    return unsavedPersonOf(identity);
  }

  private requireServable(person: Person): Person {
    if (person.isAdult) {
      throw this.personNotFound(person.tmdbId);
    }
    return person;
  }

  private personNotFound(tmdbId: number): NotFoundException {
    return new NotFoundException(ErrorCode.PERSON_NOT_FOUND, `Person ${tmdbId} not found`, {
      tmdbId,
    });
  }

  private today(): string {
    return utcDayOf(this.clock.now());
  }
}

function withDocumentFreshness(person: Person, document: StoredPersonDocument | null): Person {
  if (document !== null) {
    return { ...person, creditsSyncedAt: person.creditsSyncedAt ?? document.fetchedAt };
  }
  return person.baselineAt === null ? { ...person, creditsSyncedAt: null } : person;
}

function withRowFreshness(person: Person): Person {
  return person.baselineAt === null ? { ...person, creditsSyncedAt: null } : person;
}

function comparablePage({ person, ...page }: PersonPage): Readonly<Record<string, unknown>> {
  return {
    profile: {
      biography: person.biography,
      biographyLanguage: person.biographyLanguage,
      biographySource: person.biographySource,
      biographySourceUrl: person.biographySourceUrl,
      birthday: person.birthday,
      deathday: person.deathday,
      placeOfBirth: person.placeOfBirth,
      knownForDepartment: person.knownForDepartment,
    },
    ...page,
  };
}
