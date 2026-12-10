import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { PERSON_SYNC_OUTCOME } from '@/modules/people/domain/constants/person-sync-outcome';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonBiography } from '@/modules/people/domain/entities/person-biography';
import { rankKnownFor } from '@/modules/people/domain/policies/known-for.policy';
import { diffPersonCredits } from '@/modules/people/domain/policies/person-credit-diff.policy';
import { mergePersonCredits } from '@/modules/people/domain/policies/person-credit-merge.policy';
import { syncRetryDelayMs } from '@/modules/people/domain/policies/person-sync-retry.policy';
import {
  type IPersonMetadataPort,
  PERSON_METADATA_PORT,
} from '@/modules/people/domain/ports/person-metadata.port';
import {
  type IPersonCreditRepository,
  PERSON_CREDIT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-credit.repository.interface';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
  type PersonDetails,
} from '@/modules/people/domain/repositories/person.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  PERSON_FETCH_MODE,
  type NormalizedPerson,
  type PersonFetchMode,
} from '@/modules/shared/contracts';

import { type BiographySyncRequest, PersonBiographyService } from './person-biography.service';
import { PersonWorkEventService } from './person-work-event.service';

export type PersonSyncResult =
  | {
      outcome: typeof PERSON_SYNC_OUTCOME.SYNCED;
      person: Person;
      ukrainianBiographyDeferred: boolean;
    }
  | { outcome: typeof PERSON_SYNC_OUTCOME.GONE; person: Person }
  | { outcome: typeof PERSON_SYNC_OUTCOME.UNKNOWN; person: null };

@Injectable()
export class PersonSyncService {
  private readonly logger = new Logger(PersonSyncService.name);

  constructor(
    @Inject(PERSON_METADATA_PORT)
    private readonly metadata: IPersonMetadataPort,
    @Inject(PERSON_REPOSITORY)
    private readonly people: IPersonRepository,
    @Inject(PERSON_CREDIT_REPOSITORY)
    private readonly credits: IPersonCreditRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly workEvents: PersonWorkEventService,
    private readonly biographies: PersonBiographyService,
  ) {}

  async syncPerson(tmdbId: number, mode: PersonFetchMode): Promise<PersonSyncResult> {
    const startedAt = this.clock.now();
    const fetched = await this.fetchPerson(tmdbId, mode);
    return fetched === null ? this.markGone(tmdbId) : this.store(fetched, { mode, startedAt });
  }

  private async fetchPerson(
    tmdbId: number,
    mode: PersonFetchMode,
  ): Promise<NormalizedPerson | null> {
    try {
      return await this.metadata.fetchPerson(tmdbId, mode);
    } catch (error) {
      await this.scheduleRetry(tmdbId);
      throw error;
    }
  }

  private async scheduleRetry(tmdbId: number): Promise<void> {
    try {
      const person = await this.people.findByTmdbId(tmdbId);
      if (person === null) {
        return;
      }
      const now = this.clock.now();
      const failCount = await this.people.recordSyncFailure(person.id, now);
      if (failCount === null) {
        return;
      }
      const retryAt = new Date(now.getTime() + syncRetryDelayMs(failCount));
      await this.people.markSyncFailed(person.id, retryAt);
      this.logger.debug({ message: 'people.sync.retry_scheduled', tmdbId, failCount, retryAt });
    } catch (error) {
      this.logger.warn({
        message: 'people.sync.retry_not_scheduled',
        tmdbId,
        reason: errorMessage(error),
      });
    }
  }

  private async markGone(tmdbId: number): Promise<PersonSyncResult> {
    const person = await this.people.findByTmdbId(tmdbId);
    if (person === null) {
      return { outcome: PERSON_SYNC_OUTCOME.UNKNOWN, person: null };
    }
    const goneAt = this.clock.now();
    await this.people.markGone(person.id, goneAt);
    this.logger.debug({ message: 'people.sync.gone', tmdbId });
    return { outcome: PERSON_SYNC_OUTCOME.GONE, person: { ...person, tmdbGoneAt: goneAt } };
  }

  private async store(
    fetched: NormalizedPerson,
    request: BiographySyncRequest,
  ): Promise<PersonSyncResult> {
    const { mode } = request;
    const { biography, ukrainianBiographyDeferred } = await this.biographies.biographyOf(
      fetched,
      request,
    );
    const syncedAt = this.clock.now();
    const person = await this.people.saveDetails(personDetailsOf(fetched, biography), syncedAt);
    const isBaseline = person.baselineAt === null;
    const freshCredits = rankKnownFor(
      mergePersonCredits(fetched.credits),
      person.knownForDepartment,
    );
    const storedCredits = await this.credits.findByPerson(person.id);
    const diff = diffPersonCredits(storedCredits, freshCredits);
    const workEvents = isBaseline
      ? []
      : await this.workEvents.announcedEventsFor(person, diff.inserts, syncedAt);
    await this.credits.applyDiff(person.id, diff, {
      syncedAt,
      isBaseline,
      previousCreditsSyncedAt: person.creditsSyncedAt,
      workEvents,
    });
    if (!isBaseline && mode === PERSON_FETCH_MODE.BACKGROUND) {
      await this.workEvents.followUpPerson(person);
    }
    this.logger.debug({
      message: 'people.sync.synced',
      tmdbId: person.tmdbId,
      isBaseline,
      inserts: diff.inserts.length,
      updates: diff.updates.length,
      deletes: diff.deletes.length,
      workEvents: workEvents.length,
    });
    return {
      outcome: PERSON_SYNC_OUTCOME.SYNCED,
      ukrainianBiographyDeferred,
      person: { ...person, creditsSyncedAt: syncedAt, baselineAt: person.baselineAt ?? syncedAt },
    };
  }
}

function personDetailsOf(person: NormalizedPerson, biography: PersonBiography): PersonDetails {
  return {
    tmdbId: person.tmdbId,
    imdbId: person.imdbId,
    name: person.name,
    alsoKnownAs: person.alsoKnownAs,
    profilePath: person.profilePath,
    knownForDepartment: person.knownForDepartment,
    ...biography,
    birthday: person.birthday,
    deathday: person.deathday,
    placeOfBirth: person.placeOfBirth,
    gender: person.gender,
    popularity: person.popularity,
    isAdult: person.isAdult,
    externalIds: person.externalIds,
  };
}
