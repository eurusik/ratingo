import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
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

const EMPTY_TOTALS = { seen: 0, total: 0, inCatalog: 0 } as const;

@Injectable()
export class PersonFollowService {
  private readonly logger = new Logger(PersonFollowService.name);

  constructor(
    @Inject(PERSON_FOLLOW_REPOSITORY) private readonly follows: IPersonFollowRepository,
    @Inject(PERSON_LIBRARY_REPOSITORY) private readonly library: IPersonLibraryRepository,
    @Inject(PERSON_SYNC_QUEUE_PORT) private readonly syncQueue: IPersonSyncQueuePort,
    @Inject(CLOCK_PORT) private readonly clock: IClockPort,
  ) {}

  async follow(
    userId: string,
    personTmdbId: number,
    notifyGroups?: CreditGroup[] | null,
  ): Promise<PersonFollow> {
    const person = await this.requirePerson(personTmdbId);
    const follow = await this.follows.upsert(userId, person.personId, notifyGroups);
    if (person.baselineAt === null) {
      await this.requestFirstSync(personTmdbId);
    }
    return follow;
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
    const [totals, groupTotals, candidates] = await Promise.all([
      this.library.findTotals(userId, tmdbIds),
      this.library.findGroupTotals(userId, tmdbIds),
      this.library.findUpcomingCandidates(userId, this.today(), tmdbIds),
    ]);
    const nextUpcoming = nextUpcomingByPerson(candidates, tmdbIds);
    return {
      total,
      items: items.map((person) => {
        const main = mainGroupTotalsOf(
          groupTotals.get(person.tmdbId) ?? [],
          person.knownForDepartment,
        );
        return {
          ...person,
          progress: totals.get(person.tmdbId) ?? EMPTY_TOTALS,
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
