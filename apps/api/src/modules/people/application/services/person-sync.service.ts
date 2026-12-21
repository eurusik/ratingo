import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleDocsConfig from '@/config/people-docs.config';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOCUMENT_SAVE,
  PERSON_DOCUMENT_WRITE_OUTCOME,
  type PersonDocumentSave,
} from '@/modules/people/domain/constants/person-document.constants';
import { PERSON_SYNC_OUTCOME } from '@/modules/people/domain/constants/person-sync-outcome';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonBiography } from '@/modules/people/domain/entities/person-biography';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import { type PersonDocument } from '@/modules/people/domain/entities/person-document';
import { rankKnownFor } from '@/modules/people/domain/policies/known-for.policy';
import {
  diffPersonCredits,
  type PersonCreditDiff,
} from '@/modules/people/domain/policies/person-credit-diff.policy';
import { mergePersonCredits } from '@/modules/people/domain/policies/person-credit-merge.policy';
import {
  buildPersonDocument,
  personDocumentOf,
  personDocumentProfileOf,
} from '@/modules/people/domain/policies/person-document.policy';
import { syncRetryDelayMs } from '@/modules/people/domain/policies/person-sync-retry.policy';
import {
  type IPersonDocumentMetrics,
  PERSON_DOCUMENT_METRICS_PORT,
} from '@/modules/people/domain/ports/person-document-metrics.port';
import {
  type IPersonMetadataPort,
  PERSON_METADATA_PORT,
} from '@/modules/people/domain/ports/person-metadata.port';
import {
  type IPersonCreditRepository,
  PERSON_CREDIT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-credit.repository.interface';
import {
  type IPersonDocumentRepository,
  PERSON_DOCUMENT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-document.repository.interface';
import {
  type IPersonFollowRepository,
  PERSON_FOLLOW_REPOSITORY,
} from '@/modules/people/domain/repositories/person-follow.repository.interface';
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

import { CreditedPersonResolver } from './credited-person.resolver';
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

const STORED_AS = {
  ROWS: 'rows',
  DOCUMENT: 'document',
} as const;

type StoredAs = (typeof STORED_AS)[keyof typeof STORED_AS];

const EMPTY_DIFF: PersonCreditDiff = { inserts: [], updates: [], deletes: [] };

interface CreditsSync {
  person: Person;
  syncedAt: Date;
  freshCredits: PersonCredit[];
  storedCredits: PersonCredit[];
  document: PersonDocument;
}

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
    @Inject(PERSON_DOCUMENT_REPOSITORY)
    private readonly documents: IPersonDocumentRepository,
    @Inject(PERSON_FOLLOW_REPOSITORY)
    private readonly follows: Pick<IPersonFollowRepository, 'isFollowed'>,
    @Inject(PERSON_DOCUMENT_METRICS_PORT)
    private readonly documentMetrics: IPersonDocumentMetrics,
    @Inject(peopleDocsConfig.KEY)
    private readonly docsConfig: ConfigType<typeof peopleDocsConfig>,
    private readonly creditedPeople: CreditedPersonResolver,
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
      const person = await this.storedOrCreditedRow(tmdbId);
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

  private async storedOrCreditedRow(tmdbId: number): Promise<Person | null> {
    const stored = await this.people.findByTmdbId(tmdbId);
    if (stored !== null || !(await this.creditedPeople.storeIdentityRow(tmdbId))) {
      return stored;
    }
    return this.people.findByTmdbId(tmdbId);
  }

  private async markGone(tmdbId: number): Promise<PersonSyncResult> {
    const person = await this.storedOrCreditedRow(tmdbId);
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
    const { biography, ukrainianBiographyDeferred } = await this.biographies.biographyOf(
      fetched,
      request,
    );
    const syncedAt = this.clock.now();
    const person = await this.people.saveDetails(personDetailsOf(fetched, biography), syncedAt);
    const freshCredits = rankKnownFor(
      mergePersonCredits(fetched.credits),
      person.knownForDepartment,
    );
    const [storedCredits, storedDocument] = await Promise.all([
      this.credits.findByPerson(person.id),
      this.documents.find(person.tmdbId),
    ]);
    const document = buildPersonDocument(
      personDocumentProfileOf(person),
      storedDocument?.document ?? this.documentOfRows(person, storedCredits),
      freshCredits,
    );
    const sync: CreditsSync = { person, syncedAt, freshCredits, storedCredits, document };

    const writtenAs = (await this.keepsRows(person.id))
      ? await this.storeWithRows(sync, request.mode)
      : await this.storeDocumentOnly(sync, request.mode);

    this.logger.debug({ message: 'people.sync.synced', tmdbId: person.tmdbId, writtenAs });
    return {
      outcome: PERSON_SYNC_OUTCOME.SYNCED,
      ukrainianBiographyDeferred,
      person: {
        ...person,
        creditsSyncedAt: syncedAt,
        baselineAt:
          writtenAs === STORED_AS.DOCUMENT ? person.baselineAt : (person.baselineAt ?? syncedAt),
      },
    };
  }

  private async keepsRows(personId: string): Promise<boolean> {
    return (
      this.docsConfig.readMode !== PEOPLE_DOCS_READ_MODE.ON ||
      (await this.follows.isFollowed(personId))
    );
  }

  private documentOfRows(person: Person, rows: readonly PersonCredit[]): PersonDocument | null {
    return rows.length === 0 ? null : personDocumentOf(personDocumentProfileOf(person), rows);
  }

  private async storeWithRows(sync: CreditsSync, mode: PersonFetchMode): Promise<StoredAs> {
    await this.writeRows(sync, mode, true);
    await this.saveDocumentBesideRows(sync);
    return STORED_AS.ROWS;
  }

  private async writeRows(
    sync: CreditsSync,
    mode: PersonFetchMode,
    announcesWork: boolean,
  ): Promise<void> {
    const { person, syncedAt, freshCredits, storedCredits } = sync;
    const isBaseline = person.baselineAt === null || (!announcesWork && storedCredits.length === 0);
    const diff = diffPersonCredits(storedCredits, freshCredits);
    const workEvents =
      isBaseline || !announcesWork
        ? []
        : await this.workEvents.announcedEventsFor(person, diff.inserts, syncedAt);
    await this.credits.applyDiff(person.id, diff, {
      syncedAt,
      isBaseline,
      previousCreditsSyncedAt: person.creditsSyncedAt,
      workEvents,
    });
    if (!isBaseline && announcesWork && mode === PERSON_FETCH_MODE.BACKGROUND) {
      await this.workEvents.followUpPerson(person);
    }
    this.logger.debug({
      message: 'people.sync.rows_applied',
      tmdbId: person.tmdbId,
      isBaseline,
      inserts: diff.inserts.length,
      updates: diff.updates.length,
      deletes: diff.deletes.length,
      workEvents: workEvents.length,
    });
  }

  private async storeDocumentOnly(sync: CreditsSync, mode: PersonFetchMode): Promise<StoredAs> {
    const saved = await this.saveOnlyCopy(sync);
    if (saved === PERSON_DOCUMENT_SAVE.TOO_LARGE) {
      await this.writeRows(sync, mode, false);
      return STORED_AS.ROWS;
    }
    await this.credits.applyDiff(sync.person.id, EMPTY_DIFF, {
      syncedAt: sync.syncedAt,
      isBaseline: false,
      previousCreditsSyncedAt: sync.person.creditsSyncedAt,
      workEvents: [],
    });
    return STORED_AS.DOCUMENT;
  }

  private async saveOnlyCopy(sync: CreditsSync): Promise<PersonDocumentSave> {
    try {
      const saved = await this.saveDocument(sync);
      await this.recordDocumentWrite(sync, saved);
      return saved;
    } catch (error) {
      this.documentMetrics.recordWrite(PERSON_DOCUMENT_WRITE_OUTCOME.FAILED);
      await this.scheduleRetry(sync.person.tmdbId);
      throw error;
    }
  }

  private async saveDocumentBesideRows(sync: CreditsSync): Promise<void> {
    try {
      await this.recordDocumentWrite(sync, await this.saveDocument(sync));
    } catch (error) {
      this.documentMetrics.recordWrite(PERSON_DOCUMENT_WRITE_OUTCOME.FAILED);
      this.logger.warn({
        message: 'people.doc.write_failed',
        tmdbId: sync.person.tmdbId,
        reason: errorMessage(error),
      });
    }
  }

  private saveDocument({ person, document, syncedAt }: CreditsSync): Promise<PersonDocumentSave> {
    return this.documents.save({ tmdbId: person.tmdbId, document, fetchedAt: syncedAt });
  }

  private async recordDocumentWrite(
    { person, document }: CreditsSync,
    saved: PersonDocumentSave,
  ): Promise<void> {
    this.documentMetrics.recordWrite(saved);
    if (saved !== PERSON_DOCUMENT_SAVE.TOO_LARGE) {
      return;
    }
    this.logger.warn({
      message: 'people.doc.too_large',
      tmdbId: person.tmdbId,
      credits: document.credits.length,
    });
    await this.documents.delete(person.tmdbId);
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
