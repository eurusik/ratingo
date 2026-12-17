import { Inject, Injectable, Logger } from '@nestjs/common';

import { PERSON_STUB_BACKFILL_BATCH_SIZE } from '@/modules/people/domain/constants/person-sync.constants';
import { type PersonStubBackfillResult } from '@/modules/people/domain/entities/person-stub-backfill';
import { personStubsOf } from '@/modules/people/domain/policies/person-stub.policy';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
} from '@/modules/people/domain/repositories/person.repository.interface';
import {
  type ITitleCreditsRepository,
  TITLE_CREDITS_REPOSITORY,
} from '@/modules/people/domain/repositories/title-credits.repository.interface';

@Injectable()
export class PersonStubService {
  private readonly logger = new Logger(PersonStubService.name);

  constructor(
    @Inject(TITLE_CREDITS_REPOSITORY)
    private readonly titleCredits: ITitleCreditsRepository,
    @Inject(PERSON_REPOSITORY)
    private readonly people: IPersonRepository,
  ) {}

  async upsertShortCreditPeopleWithoutRows(mediaItemId: string): Promise<void> {
    const [credits, fullCreditPeople] = await Promise.all([
      this.titleCredits.findByMediaItemId(mediaItemId),
      this.titleCredits.findFullCreditPeople(mediaItemId),
    ]);
    const withRows = new Set(fullCreditPeople.map((person) => person.tmdbId));
    const stubs = personStubsOf([credits], []).filter((stub) => !withRows.has(stub.tmdbId));
    if (stubs.length > 0) {
      await this.people.upsertStubs(stubs);
    }
  }

  async backfillFromCatalog(): Promise<PersonStubBackfillResult> {
    let afterMediaItemId: string | null = null;
    let titles = 0;
    let stubs = 0;
    let pageSize: number;
    do {
      const page = await this.titleCredits.findPage({
        afterMediaItemId,
        limit: PERSON_STUB_BACKFILL_BATCH_SIZE,
      });
      const pageStubs = personStubsOf(
        page.map(({ credits }) => credits),
        [],
      );
      if (pageStubs.length > 0) {
        await this.people.upsertStubs(pageStubs);
      }
      titles += page.length;
      stubs += pageStubs.length;
      pageSize = page.length;
      afterMediaItemId = page.at(-1)?.mediaItemId ?? afterMediaItemId;
    } while (pageSize === PERSON_STUB_BACKFILL_BATCH_SIZE);
    this.logger.log({ message: 'people.stub_backfill.finished', titles, stubs });
    return { titles, stubs };
  }
}
