import { Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { NotFoundException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import {
  PERSON_PAGE_LIMITS,
  PERSON_CREDITS_SORT,
} from '@/modules/people/domain/constants/person-page.constants';
import { isPersonStub, type Person } from '@/modules/people/domain/entities/person';
import { pickDefaultCreditGroup } from '@/modules/people/domain/policies/default-credit-group.policy';
import {
  PERSON_ENRICHMENT_PORT,
  type IPersonEnrichmentPort,
} from '@/modules/people/domain/ports/person-enrichment.port';
import {
  PERSON_READ_REPOSITORY,
  type IPersonReadRepository,
} from '@/modules/people/domain/repositories/person-read.repository.interface';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
  type PersonCreditView,
  type PersonGroupSummary,
} from '@/modules/people/domain/types/person-read.types';
import { utcDayOf } from '@/modules/people/domain/utils/utc-day';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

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
  ) {}

  async getPage(tmdbId: number, visitor: VisitorKind): Promise<PersonPage> {
    const stored = await this.requirePerson(tmdbId);
    const person = this.requireServable(await this.refreshOrKeep(stored, visitor));
    const today = this.today();

    const [groups, comingUp, knownFor] = await Promise.all([
      this.people.listGroupSummaries(person.id, today),
      this.people.listComingUp(person.id, today),
      this.people.listKnownFor(person.id, today),
    ]);
    const defaultGroup = pickDefaultCreditGroup(person.knownForDepartment, groups);
    const credits = await this.loadFirstCreditsPage(person.id, defaultGroup, today);

    return { person, groups, defaultGroup, comingUp, knownFor, credits };
  }

  async getCredits(tmdbId: number, request: PersonCreditsRequest): Promise<PersonCreditsResult> {
    const person = await this.requirePerson(tmdbId);
    const today = this.today();
    const group = request.group ?? (await this.resolveDefaultGroup(person, today));
    const isStub = isPersonStub(person);
    if (group === null) {
      return { group, isStub, ...EMPTY_SLICE };
    }
    const slice = await this.people.listCredits(person.id, { ...request, group }, today);
    return { group, isStub, ...slice };
  }

  private async loadFirstCreditsPage(
    personId: string,
    group: CreditGroup | null,
    today: string,
  ): Promise<PersonCreditsSlice> {
    if (group === null) {
      return EMPTY_SLICE;
    }
    return this.people.listCredits(
      personId,
      {
        group,
        upcoming: false,
        sort: PERSON_CREDITS_SORT.NEWEST,
        limit: PERSON_PAGE_LIMITS.CREDITS_DEFAULT,
        offset: 0,
      },
      today,
    );
  }

  private async refreshOrKeep(stored: Person, visitor: VisitorKind): Promise<Person> {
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

  private async resolveDefaultGroup(person: Person, today: string): Promise<CreditGroup | null> {
    const groups = await this.people.listGroupSummaries(person.id, today);
    return pickDefaultCreditGroup(person.knownForDepartment, groups);
  }

  private async requirePerson(tmdbId: number): Promise<Person> {
    const person = await this.people.findByTmdbId(tmdbId);
    if (person === null) {
      throw this.personNotFound(tmdbId);
    }
    return this.requireServable(person);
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
