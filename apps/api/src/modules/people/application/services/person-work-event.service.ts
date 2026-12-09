import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { TITLE_IMPORTS_PER_PERSON_RUN } from '@/modules/people/domain/constants/work-event.constants';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import {
  type PersonWorkEvent,
  type WorkEventAuthor,
} from '@/modules/people/domain/entities/person-work-event';
import {
  announcedEventsOf,
  isTitleImportCandidate,
  pickTitleImports,
} from '@/modules/people/domain/policies/work-event.policy';
import {
  type IPersonWorkNotifierPort,
  PERSON_WORK_NOTIFIER_PORT,
} from '@/modules/people/domain/ports/person-work-notifier.port';
import {
  type ITitleImportPort,
  TITLE_IMPORT_PORT,
} from '@/modules/people/domain/ports/title-import.port';
import {
  type IPersonWorkEventRepository,
  PERSON_WORK_EVENT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-work-event.repository.interface';
import { type PersonCreditKey } from '@/modules/people/domain/utils/person-credit-key';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

@Injectable()
export class PersonWorkEventService {
  private readonly logger = new Logger(PersonWorkEventService.name);

  constructor(
    @Inject(PERSON_WORK_EVENT_REPOSITORY)
    private readonly events: IPersonWorkEventRepository,
    @Inject(TITLE_IMPORT_PORT)
    private readonly titleImports: ITitleImportPort,
    @Inject(PERSON_WORK_NOTIFIER_PORT)
    private readonly notifier: IPersonWorkNotifierPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async announcedEventsFor(
    person: WorkEventAuthor,
    newCredits: readonly PersonCredit[],
    occurredAt: Date,
  ): Promise<PersonWorkEvent[]> {
    if (newCredits.length === 0) {
      return [];
    }
    const catalogStatuses = await this.events.findCatalogStatuses(newCredits);
    return announcedEventsOf({ person, credits: newCredits, catalogStatuses, now: occurredAt });
  }

  async followUpPerson(person: WorkEventAuthor): Promise<void> {
    try {
      await this.requestFollowUps(person);
    } catch (error) {
      this.logger.warn({
        message: 'people.events.person_follow_up_failed',
        personId: person.id,
        reason: errorMessage(error),
      });
    }
  }

  async recordTitleSynced(title: PersonCreditKey): Promise<void> {
    const written = await this.writeOpenCreditEvents(title);
    const notify = await this.events.hasNotifiableEvents(title);
    if (notify) {
      await this.notifier.requestNotification(title);
    }
    this.logger.debug({
      message: 'people.events.title_synced',
      mediaType: title.mediaType,
      titleTmdbId: title.titleTmdbId,
      written,
      notify,
    });
  }

  private async requestFollowUps(person: WorkEventAuthor): Promise<void> {
    const titles = await this.events.findNotifiableTitles(person.id);
    const catalogTitles = titles.filter((title) => title.inCatalog);
    for (const title of catalogTitles) {
      await this.notifier.requestNotification(title);
    }
    const imports = await this.titlesToImport(
      person,
      titles.filter((title) => !title.inCatalog),
    );
    if (imports.length > 0) {
      await this.titleImports.requestImports(imports);
    }
    this.logger.debug({
      message: 'people.events.person_followed_up',
      personId: person.id,
      notifications: catalogTitles.length,
      imports: imports.length,
    });
  }

  private async titlesToImport(
    person: WorkEventAuthor,
    eventTitles: readonly PersonCreditKey[],
  ): Promise<PersonCreditKey[]> {
    const now = this.clock.now();
    const openCredits = await this.events.findFollowedOpenCreditsOutsideCatalog(person.id);
    return pickTitleImports(
      eventTitles,
      openCredits.filter((credit) => isTitleImportCandidate(credit, person.isAdult, now)),
      TITLE_IMPORTS_PER_PERSON_RUN,
    );
  }

  private async writeOpenCreditEvents(title: PersonCreditKey): Promise<number> {
    const openCredits = await this.events.findOpenCreditsOfTitle(title);
    if (openCredits.length === 0) {
      return 0;
    }
    const catalogStatuses = await this.events.findCatalogStatuses([title]);
    const now = this.clock.now();
    const events = openCredits.flatMap(({ person, credit }) =>
      announcedEventsOf({ person, credits: [credit], catalogStatuses, now }),
    );
    return events.length === 0 ? 0 : this.events.insertEvents(events);
  }
}
