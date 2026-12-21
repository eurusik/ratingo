import { MediaType } from '@/common/enums/media-type.enum';
import { type IClockPort } from '@/modules/shared/clock';
import {
  PERSON_CREDIT_TYPE,
  type NormalizedPerson,
  type NormalizedPersonCredit,
  type PersonFetchMode,
} from '@/modules/shared/contracts';

import { PersonBiographyService } from '../application/services/person-biography.service';
import { type Person, type PersonStub } from '../domain/entities/person';
import { type PersonBiography } from '../domain/entities/person-biography';
import { type PersonCredit } from '../domain/entities/person-credit';
import { type PersonDocumentSource } from '../domain/entities/person-document';
import { type PersonCreditDiff } from '../domain/policies/person-credit-diff.policy';
import { type IPersonMetadataPort } from '../domain/ports/person-metadata.port';
import {
  type IWikiBiographyPort,
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_NO_ARTICLE_REASON,
  type WikiBiographyLookup,
  type WikiLookupRequest,
} from '../domain/ports/wiki-biography.port';
import {
  type CreditDiffApplication,
  type FollowBaseline,
  type IPersonCreditRepository,
} from '../domain/repositories/person-credit.repository.interface';
import {
  type FollowedPeopleDueQuery,
  type IPersonRepository,
  type StubCleanupBatch,
  type PersonDetails,
} from '../domain/repositories/person.repository.interface';
import { personCreditKeyOf, type PersonCreditKey } from '../domain/utils/person-credit-key';

import { InMemoryWorkEventLedger } from './work-event-ledger.testing';

const TMDB_GENRE_DRAMA = 18;

export interface StoredPerson extends Person {
  syncFailCount: number;
  syncRetryAt: Date | null;
}

export function storedPersonOf(
  overrides: Partial<StoredPerson> & { tmdbId: number },
): StoredPerson {
  return {
    id: `person-${overrides.tmdbId}`,
    imdbId: null,
    name: 'Stub Name',
    alsoKnownAs: [],
    profilePath: null,
    knownForDepartment: null,
    biography: null,
    biographyLanguage: null,
    biographySource: null,
    biographySourceUrl: null,
    birthday: null,
    deathday: null,
    placeOfBirth: null,
    gender: null,
    popularity: null,
    isAdult: false,
    externalIds: {},
    detailsSyncedAt: null,
    creditsSyncedAt: null,
    baselineAt: null,
    tmdbGoneAt: null,
    syncFailCount: 0,
    syncRetryAt: null,
    ...overrides,
  };
}

function biographyOf(person: Person): PersonBiography {
  return {
    biography: person.biography,
    biographyLanguage: person.biographyLanguage,
    biographySource: person.biographySource,
    biographySourceUrl: person.biographySourceUrl,
  };
}

export class InMemoryPersonRepository implements IPersonRepository {
  readonly people = new Map<number, StoredPerson>();

  findByTmdbId(tmdbId: number): Promise<Person | null> {
    const stored = this.people.get(tmdbId);
    return Promise.resolve(stored === undefined ? null : { ...stored });
  }

  deleteStubsCoveredByCredits(): Promise<StubCleanupBatch> {
    return Promise.resolve({ scanned: 0, deleted: 0, lastPersonId: null });
  }

  upsertStubs(stubs: PersonStub[]): Promise<void> {
    for (const stub of stubs) {
      const stored = this.people.get(stub.tmdbId);
      if (stored === undefined) {
        this.people.set(stub.tmdbId, storedPersonOf(stub));
      }
    }
    return Promise.resolve();
  }

  saveDetails(details: PersonDetails, syncedAt: Date): Promise<Person> {
    const stored = this.people.get(details.tmdbId) ?? storedPersonOf({ tmdbId: details.tmdbId });
    const saved: StoredPerson = {
      ...stored,
      ...details,
      ...(details.biography === null ? biographyOf(stored) : {}),
      detailsSyncedAt: syncedAt,
      tmdbGoneAt: null,
      syncFailCount: 0,
      syncRetryAt: null,
    };
    this.people.set(details.tmdbId, saved);
    return Promise.resolve({ ...saved });
  }

  recordSyncFailure(personId: string, now: Date): Promise<number | null> {
    const person = this.byId(personId);
    if (person.syncRetryAt !== null && person.syncRetryAt > now) {
      return Promise.resolve(null);
    }
    person.syncFailCount += 1;
    return Promise.resolve(person.syncFailCount);
  }

  markSyncFailed(personId: string, retryAt: Date): Promise<void> {
    this.byId(personId).syncRetryAt = retryAt;
    return Promise.resolve();
  }

  markGone(personId: string, at: Date): Promise<void> {
    this.byId(personId).tmdbGoneAt = at;
    return Promise.resolve();
  }

  findFollowedDueForSync(query: FollowedPeopleDueQuery): Promise<number[]> {
    return Promise.resolve([...this.people.keys()].slice(0, query.limit));
  }

  countFollowedAwaitingRetry(): Promise<number> {
    return Promise.resolve(0);
  }

  setCreditsSynced(personId: string, application: CreditDiffApplication): void {
    const person = this.byId(personId);
    if (person.creditsSyncedAt?.getTime() !== application.previousCreditsSyncedAt?.getTime()) {
      throw new Error('Person credits changed while the sync was running');
    }
    person.creditsSyncedAt = application.syncedAt;
    if (application.isBaseline) {
      person.baselineAt = application.syncedAt;
    }
  }

  byId(personId: string): StoredPerson {
    const person = [...this.people.values()].find(({ id }) => id === personId);
    if (person === undefined) {
      throw new Error(`No person ${personId}`);
    }
    return person;
  }
}

export class InMemoryPersonCreditRepository implements IPersonCreditRepository {
  readonly credits = new Map<string, PersonCredit[]>();

  readonly appliedDiffs: PersonCreditDiff[] = [];

  private readonly firstSeen = new Map<string, Date>();

  constructor(
    private readonly people: InMemoryPersonRepository,
    readonly ledger: InMemoryWorkEventLedger = new InMemoryWorkEventLedger(),
  ) {}

  findByPerson(personId: string): Promise<PersonCredit[]> {
    return Promise.resolve([...(this.credits.get(personId) ?? [])]);
  }

  applyDiff(
    personId: string,
    diff: PersonCreditDiff,
    application: CreditDiffApplication,
  ): Promise<void> {
    this.people.setCreditsSynced(personId, application);
    this.appliedDiffs.push(diff);
    const byKey = new Map(
      (this.credits.get(personId) ?? []).map((credit) => [personCreditKeyOf(credit), credit]),
    );
    for (const key of diff.deletes) {
      byKey.delete(personCreditKeyOf(key));
    }
    for (const credit of diff.updates) {
      byKey.set(personCreditKeyOf(credit), credit);
    }
    for (const credit of diff.inserts) {
      byKey.set(personCreditKeyOf(credit), {
        ...credit,
        isBaseline: application.isBaseline || credit.isBaseline,
      });
      this.firstSeen.set(firstSeenKeyOf(personId, credit), application.syncedAt);
    }
    this.credits.set(personId, [...byKey.values()]);
    this.ledger.insert(application.workEvents);
    return Promise.resolve();
  }

  evictUnfollowed(): Promise<number> {
    return Promise.resolve(0);
  }

  replaceWithBaseline(personId: string, baseline: FollowBaseline): Promise<void> {
    this.credits.set(
      personId,
      baseline.credits.map((credit) => ({ ...credit, isBaseline: true })),
    );
    for (const credit of baseline.credits) {
      this.firstSeen.set(firstSeenKeyOf(personId, credit), baseline.baselineAt);
    }
    const person = this.people.byId(personId);
    person.baselineAt = baseline.baselineAt;
    person.creditsSyncedAt = person.creditsSyncedAt ?? baseline.fetchedAt;
    return Promise.resolve();
  }

  dropRowsOfUnfollowedWithDocuments(): Promise<number> {
    return Promise.resolve(0);
  }

  resetBaseline(personId: string): Promise<void> {
    this.people.byId(personId).baselineAt = null;
    return Promise.resolve();
  }

  findDocumentSources(
    afterPersonId: string | null,
    limit: number,
  ): Promise<PersonDocumentSource[]> {
    const sources = [...this.people.people.values()]
      .filter((person) => person.creditsSyncedAt !== null)
      .filter((person) => (this.credits.get(person.id) ?? []).length > 0)
      .filter((person) => afterPersonId === null || person.id > afterPersonId)
      .sort((a, b) => a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((person) => ({
        person,
        credits: [...(this.credits.get(person.id) ?? [])],
        creditsSyncedAt: person.creditsSyncedAt as Date,
      }));
    return Promise.resolve(sources);
  }

  firstSeenAt(personId: string, title: PersonCreditKey): Date {
    const seenAt = this.firstSeen.get(firstSeenKeyOf(personId, title));
    if (seenAt === undefined) {
      throw new Error(`No stored credit ${personCreditKeyOf(title)} of ${personId}`);
    }
    return seenAt;
  }
}

function firstSeenKeyOf(personId: string, title: PersonCreditKey): string {
  return `${personId}|${personCreditKeyOf(title)}`;
}

type MetadataAnswer = NormalizedPerson | null | Error;

export class FakePersonMetadata implements IPersonMetadataPort {
  readonly calls: { tmdbId: number; mode: PersonFetchMode }[] = [];

  private readonly answers = new Map<number, MetadataAnswer>();

  private gate: Promise<void> = Promise.resolve();

  answer(tmdbId: number, answer: MetadataAnswer): void {
    this.answers.set(tmdbId, answer);
  }

  holdUntil(gate: Promise<void>): void {
    this.gate = gate;
  }

  async fetchPerson(tmdbId: number, mode: PersonFetchMode): Promise<NormalizedPerson | null> {
    this.calls.push({ tmdbId, mode });
    await this.gate;
    const answer = this.answers.get(tmdbId) ?? null;
    if (answer instanceof Error) {
      throw answer;
    }
    return answer;
  }
}

export function tmdbCreditOf(
  overrides: Partial<NormalizedPersonCredit> & { titleTmdbId: number },
): NormalizedPersonCredit {
  return {
    mediaType: MediaType.MOVIE,
    creditType: PERSON_CREDIT_TYPE.CAST,
    department: 'Acting',
    job: null,
    character: 'Hero',
    episodeCount: null,
    order: 0,
    title: `Title ${overrides.titleTmdbId}`,
    originalTitle: null,
    posterPath: null,
    releaseDate: '2020-05-01',
    genreIds: [TMDB_GENRE_DRAMA],
    voteCount: 1000,
    voteAverage: 7.5,
    popularity: 20,
    isAdult: false,
    ...overrides,
  };
}

export class FakeWikiBiography implements IWikiBiographyPort {
  readonly calls: ({ wikidataId: string } & WikiLookupRequest)[] = [];

  private readonly answers = new Map<string, WikiBiographyLookup | Error>();

  answer(wikidataId: string, answer: WikiBiographyLookup | Error): void {
    this.answers.set(wikidataId, answer);
  }

  findUkrainianIntro(wikidataId: string, request: WikiLookupRequest): Promise<WikiBiographyLookup> {
    this.calls.push({ wikidataId, ...request });
    const answer = this.answers.get(wikidataId) ?? {
      status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE,
      reason: WIKI_NO_ARTICLE_REASON.NO_SITELINK,
    };
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  }
}

export function personBiographiesOf(
  people: IPersonRepository,
  clock: IClockPort,
  wikipedia: IWikiBiographyPort = new FakeWikiBiography(),
): PersonBiographyService {
  return new PersonBiographyService(wikipedia, people, clock);
}

export function tmdbPersonOf(
  tmdbId: number,
  credits: NormalizedPersonCredit[],
  overrides: Partial<NormalizedPerson> = {},
): NormalizedPerson {
  return {
    tmdbId,
    imdbId: 'nm0000001',
    name: 'Real Name',
    alsoKnownAs: ['Alias'],
    profilePath: '/real.jpg',
    knownForDepartment: 'Acting',
    biography: 'Біографія',
    biographyLanguage: 'uk',
    birthday: '1970-01-01',
    deathday: null,
    placeOfBirth: 'Kyiv',
    gender: 2,
    popularity: 12.5,
    isAdult: false,
    externalIds: { imdb_id: 'nm0000001' },
    credits,
    ...overrides,
  };
}
