import { type PeopleDocsConfig } from '@/config/people-docs.config';
import { type IClockPort } from '@/modules/shared/clock';

import { CreditedPersonResolver } from '../application/services/credited-person.resolver';
import { type PersonBiographyService } from '../application/services/person-biography.service';
import { PersonSyncService } from '../application/services/person-sync.service';
import { type PersonWorkEventService } from '../application/services/person-work-event.service';
import {
  DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE,
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOCUMENT_SAVE,
  type PersonDocBackfillOutcome,
  type PersonDocShadowOutcome,
  type PersonDocShadowSurface,
  type PersonDocumentSave,
  type PersonDocumentWriteOutcome,
} from '../domain/constants/person-document.constants';
import { type PersonStub } from '../domain/entities/person';
import {
  type PersonDocumentsSaved,
  type PersonDocumentToSave,
  type StoredPersonDocument,
} from '../domain/entities/person-document';
import { type IPersonDocumentMetrics } from '../domain/ports/person-document-metrics.port';
import { type IPersonMetadataPort } from '../domain/ports/person-metadata.port';
import { type IPersonCreditRepository } from '../domain/repositories/person-credit.repository.interface';
import { type IPersonDocumentRepository } from '../domain/repositories/person-document.repository.interface';
import { type IPersonRepository } from '../domain/repositories/person.repository.interface';

export function peopleDocsSettingsOf(overrides: Partial<PeopleDocsConfig> = {}): PeopleDocsConfig {
  return {
    readMode: PEOPLE_DOCS_READ_MODE.OFF,
    shadowSample: DEFAULT_PEOPLE_DOCS_SHADOW_SAMPLE,
    unfollowedRowsCleanup: false,
    ...overrides,
  };
}

export class InMemoryPersonDocumentRepository implements IPersonDocumentRepository {
  readonly documents = new Map<number, StoredPersonDocument>();
  readonly seen = new Map<number, Date>();
  readonly tooLarge = new Set<number>();
  failure: Error | null = null;

  find(tmdbId: number): Promise<StoredPersonDocument | null> {
    return Promise.resolve(this.documents.get(tmdbId) ?? null);
  }

  save(document: PersonDocumentToSave): Promise<PersonDocumentSave> {
    if (this.failure !== null) {
      return Promise.reject(this.failure);
    }
    return Promise.resolve(this.saveNow(document));
  }

  private saveNow(document: PersonDocumentToSave): PersonDocumentSave {
    if (this.tooLarge.has(document.tmdbId)) {
      return PERSON_DOCUMENT_SAVE.TOO_LARGE;
    }
    const stored = this.documents.get(document.tmdbId);
    if (stored !== undefined && stored.fetchedAt > document.fetchedAt) {
      return PERSON_DOCUMENT_SAVE.UNCHANGED;
    }
    if (
      stored !== undefined &&
      JSON.stringify(stored.document) === JSON.stringify(document.document)
    ) {
      return PERSON_DOCUMENT_SAVE.UNCHANGED;
    }
    this.documents.set(document.tmdbId, structuredClone(document));
    return PERSON_DOCUMENT_SAVE.SAVED;
  }

  saveMissing(documents: readonly PersonDocumentToSave[]): Promise<PersonDocumentsSaved> {
    const result: PersonDocumentsSaved = { saved: 0, tooLarge: [] };
    for (const document of documents) {
      if (this.tooLarge.has(document.tmdbId)) {
        result.tooLarge.push(document.tmdbId);
      } else if (!this.documents.has(document.tmdbId)) {
        this.documents.set(document.tmdbId, structuredClone(document));
        result.saved += 1;
      }
    }
    return Promise.resolve(result);
  }

  delete(tmdbId: number): Promise<void> {
    this.documents.delete(tmdbId);
    return Promise.resolve();
  }

  markSeen(tmdbId: number, seenAt: Date): Promise<void> {
    if (this.documents.has(tmdbId)) {
      this.seen.set(tmdbId, seenAt);
    }
    return Promise.resolve();
  }
}

export class RecordingPersonDocumentMetrics implements IPersonDocumentMetrics {
  readonly writes: PersonDocumentWriteOutcome[] = [];
  readonly backfill = new Map<PersonDocBackfillOutcome, number>();

  recordWrite(outcome: PersonDocumentWriteOutcome): void {
    this.writes.push(outcome);
  }

  readonly shadow: string[] = [];

  recordShadow(surface: PersonDocShadowSurface, outcome: PersonDocShadowOutcome): void {
    this.shadow.push(`${surface}:${outcome}`);
  }

  recordBackfill(outcome: PersonDocBackfillOutcome, documents: number): void {
    this.backfill.set(outcome, (this.backfill.get(outcome) ?? 0) + documents);
  }
}

export class InMemoryFollowedPeople {
  readonly followed = new Set<string>();

  isFollowed = (personId: string): Promise<boolean> => Promise.resolve(this.followed.has(personId));
}

export interface PersonSyncParts {
  metadata: IPersonMetadataPort;
  people: IPersonRepository;
  credits: IPersonCreditRepository;
  clock: IClockPort;
  workEvents: PersonWorkEventService;
  biographies: PersonBiographyService;
  documents?: IPersonDocumentRepository;
  followedPeople?: InMemoryFollowedPeople;
  metrics?: IPersonDocumentMetrics;
  settings?: PeopleDocsConfig;
  creditedIdentities?: ReadonlyMap<number, PersonStub>;
}

export function personSyncServiceOf(parts: PersonSyncParts): PersonSyncService {
  const followedPeople = parts.followedPeople ?? new InMemoryFollowedPeople();
  return new PersonSyncService(
    parts.metadata,
    parts.people,
    parts.credits,
    parts.clock,
    parts.workEvents,
    parts.biographies,
    parts.documents ?? new InMemoryPersonDocumentRepository(),
    followedPeople,
    parts.metrics ?? new RecordingPersonDocumentMetrics(),
    parts.settings ?? peopleDocsSettingsOf(),
    new CreditedPersonResolver(parts.people, {
      findCreditedIdentity: (tmdbId: number) =>
        Promise.resolve(parts.creditedIdentities?.get(tmdbId) ?? null),
    }),
  );
}
