import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleDocsConfig from '@/config/people-docs.config';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import { PEOPLE_DOCS_READ_MODE } from '@/modules/people/domain/constants/person-document.constants';
import {
  type FollowedPerson,
  type Page,
  type PageRequest,
  type PersonRef,
} from '@/modules/people/domain/entities/followed-person';
import {
  type PersonFollow,
  type PersonFollowSettings,
} from '@/modules/people/domain/entities/person-follow';
import { type UpcomingTitle } from '@/modules/people/domain/entities/person-upcoming';
import { mainGroupTotalsOf } from '@/modules/people/domain/policies/person-progress.policy';
import {
  buildUpcomingTitles,
  nextUpcomingByPerson,
} from '@/modules/people/domain/policies/person-upcoming.policy';
import {
  PERSON_SYNC_QUEUE_PORT,
  PERSON_SYNC_REASON,
  type IPersonSyncQueuePort,
} from '@/modules/people/domain/ports/person-sync-queue.port';
import {
  type IPersonCreditRepository,
  PERSON_CREDIT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-credit.repository.interface';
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

const EMPTY_TOTALS = { seen: 0, total: 0, inCatalog: 0 } as const;

@Injectable()
export class PersonFollowService {
  private readonly logger = new Logger(PersonFollowService.name);

  constructor(
    @Inject(PERSON_FOLLOW_REPOSITORY) private readonly follows: IPersonFollowRepository,
    @Inject(PERSON_LIBRARY_REPOSITORY) private readonly library: IPersonLibraryRepository,
    @Inject(PERSON_SYNC_QUEUE_PORT) private readonly syncQueue: IPersonSyncQueuePort,
    @Inject(CLOCK_PORT) private readonly clock: IClockPort,
    @Inject(PERSON_DOCUMENT_REPOSITORY) private readonly documents: IPersonDocumentRepository,
    @Inject(PERSON_CREDIT_REPOSITORY) private readonly credits: IPersonCreditRepository,
    @Inject(peopleDocsConfig.KEY)
    private readonly docsConfig: ConfigType<typeof peopleDocsConfig>,
    private readonly creditedPeople: CreditedPersonResolver,
  ) {}

  async follow(
    userId: string,
    personTmdbId: number,
    notifyGroups?: CreditGroup[] | null,
  ): Promise<PersonFollow> {
    const person = await this.requireFollowablePerson(personTmdbId);
    if (this.docsConfig.readMode === PEOPLE_DOCS_READ_MODE.ON) {
      return this.followFromDocument(userId, person, notifyGroups);
    }
    const follow = await this.follows.upsert(userId, person.personId, notifyGroups);
    if (person.baselineAt === null) {
      await this.requestFirstSync(personTmdbId);
    }
    return follow;
  }

  private async followFromDocument(
    userId: string,
    person: PersonRef,
    notifyGroups?: CreditGroup[] | null,
  ): Promise<PersonFollow> {
    const wasFollowed = await this.follows.isFollowed(person.personId);
    if (!wasFollowed || person.baselineAt === null) {
      await this.establishBaselineOrSync(person);
    }
    const follow = await this.follows.upsert(userId, person.personId, notifyGroups);
    if (wasFollowed) {
      await this.repairMissingBaseline(person.tmdbId);
    }
    return follow;
  }

  private async repairMissingBaseline(tmdbId: number): Promise<void> {
    const current = await this.follows.findPersonRef(tmdbId);
    if (current !== null && current.baselineAt === null) {
      await this.establishBaselineOrSync(current);
    }
  }

  private async establishBaselineOrSync(person: PersonRef): Promise<void> {
    try {
      await this.establishBaseline(person);
    } catch (error) {
      this.logger.warn({
        message: 'people.follow.baseline_failed',
        tmdbId: person.tmdbId,
        reason: errorMessage(error),
      });
      await this.resetBaselineQuietly(person);
      await this.requestFirstSync(person.tmdbId);
    }
  }

  private async resetBaselineQuietly(person: PersonRef): Promise<void> {
    try {
      await this.credits.resetBaseline(person.personId);
    } catch (error) {
      this.logger.warn({
        message: 'people.follow.baseline_reset_failed',
        tmdbId: person.tmdbId,
        reason: errorMessage(error),
      });
    }
  }

  private async establishBaseline(person: PersonRef): Promise<void> {
    const stored = await this.documents.find(person.tmdbId);
    if (stored !== null) {
      await this.credits.replaceWithBaseline(person.personId, {
        credits: stored.document.credits,
        baselineAt: this.clock.now(),
        fetchedAt: stored.fetchedAt,
      });
      return;
    }
    if (person.baselineAt !== null) {
      await this.credits.resetBaseline(person.personId);
    }
    await this.requestFirstSync(person.tmdbId);
  }

  async getFollow(userId: string, personTmdbId: number): Promise<PersonFollowSettings> {
    const settings = await this.follows.findSettings(userId, personTmdbId);
    if (settings === null) {
      throw new PersonNotFoundException(personTmdbId);
    }
    return settings;
  }

  async unfollow(userId: string, personTmdbId: number): Promise<void> {
    await this.follows.remove(userId, personTmdbId);
  }

  async listFollowed(userId: string, page: PageRequest): Promise<Page<FollowedPerson>> {
    const { items, total } = await this.follows.findPage(userId, page);
    const tmdbIds = items.map((person) => person.tmdbId);
    const today = this.today();
    const [summaries, candidates] = await Promise.all([
      this.library.findSummaries(userId, tmdbIds, today),
      this.library.findUpcomingCandidates(userId, today, tmdbIds),
    ]);
    const nextUpcoming = nextUpcomingByPerson(candidates, tmdbIds);
    return {
      total,
      items: items.map((person) => {
        const summary = summaries.get(person.tmdbId);
        const main = mainGroupTotalsOf(summary?.groups ?? [], person.knownForDepartment);
        return {
          ...person,
          progress: summary?.totals ?? EMPTY_TOTALS,
          mainGroup: main?.group ?? null,
          mainGroupProgress:
            main === null
              ? null
              : { seen: main.seen, total: main.total, inCatalog: main.inCatalog },
          nextUpcoming: nextUpcoming.get(person.tmdbId) ?? null,
        };
      }),
    };
  }

  listFollowedTmdbIds(userId: string): Promise<number[]> {
    return this.follows.findTmdbIds(userId);
  }

  async listUpcoming(userId: string, page: PageRequest): Promise<Page<UpcomingTitle>> {
    const candidates = await this.library.findUpcomingCandidates(userId, this.today(), null);
    const titles = buildUpcomingTitles(candidates);
    return {
      total: titles.length,
      items: titles.slice(page.offset, page.offset + page.limit),
    };
  }

  private today(): string {
    return utcDayOf(this.clock.now());
  }

  private async requirePerson(tmdbId: number): Promise<PersonRef> {
    const person = await this.follows.findPersonRef(tmdbId);
    if (person === null) {
      throw new PersonNotFoundException(tmdbId);
    }
    return person;
  }

  private async requireFollowablePerson(tmdbId: number): Promise<PersonRef> {
    const stored = await this.follows.findPersonRef(tmdbId);
    if (stored !== null) {
      return stored;
    }
    if (!(await this.creditedPeople.storeIdentityRow(tmdbId))) {
      throw new PersonNotFoundException(tmdbId);
    }
    return this.requirePerson(tmdbId);
  }

  private async requestFirstSync(tmdbId: number): Promise<void> {
    try {
      await this.syncQueue.enqueueSync(tmdbId, PERSON_SYNC_REASON.FOLLOWED);
    } catch (error) {
      this.logger.warn({
        message: 'people.follow.first_sync_enqueue_failed',
        tmdbId,
        reason: errorMessage(error),
      });
    }
  }
}
