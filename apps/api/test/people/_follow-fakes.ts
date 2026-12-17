import { MediaType } from '../../src/common/enums/media-type.enum';
import { type CreditGroup } from '../../src/modules/people/domain/constants/credit-group';
import {
  SEEN_LIBRARY_STATES,
  type LibraryState,
} from '../../src/modules/people/domain/constants/person-library.constants';
import {
  type FollowedPersonRecord,
  type Page,
  type PageRequest,
  type PersonRef,
} from '../../src/modules/people/domain/entities/followed-person';
import { type CatalogMediaRef } from '../../src/modules/people/domain/entities/catalog-media-ref';
import {
  type PersonFollow,
  type PersonFollowSettings,
} from '../../src/modules/people/domain/entities/person-follow';
import {
  type CatalogTitle,
  type PersonLibraryCredit,
  type PersonLibrarySummary,
} from '../../src/modules/people/domain/entities/person-library';
import {
  computeGroupProgress,
  isCountedCredit,
} from '../../src/modules/people/domain/policies/person-progress.policy';
import { type UpcomingCreditCandidate } from '../../src/modules/people/domain/entities/person-upcoming';
import {
  type IPersonSyncQueuePort,
  type PersonSyncReason,
} from '../../src/modules/people/domain/ports/person-sync-queue.port';
import { isUpcomingCredit } from '../../src/modules/people/domain/policies/upcoming-credit.policy';
import { type IPersonFollowRepository } from '../../src/modules/people/domain/repositories/person-follow.repository.interface';
import { type IPersonLibraryRepository } from '../../src/modules/people/domain/repositories/person-library.repository.interface';

export interface SeedPerson {
  personId: string;
  tmdbId: number;
  name: string;
  profilePath: string | null;
  knownForDepartment: string | null;
  baselineAt: Date | null;
  isAdult?: boolean;
}

export interface SeedCredit {
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: CreditGroup[];
  title: string;
  releaseDate: string | null;
  knownForRank?: number | null;
  popularity?: number | null;
  character?: string | null;
  episodeCount?: number | null;
  billingOrder?: number | null;
  voteCount?: number | null;
  voteAverage?: number | null;
  isBaseline?: boolean;
}

interface FollowRow extends PersonFollow {
  seq: number;
}

const titleKey = (mediaType: MediaType, tmdbId: number) => `${mediaType}:${tmdbId}`;

export class InMemoryPeopleStore {
  people = new Map<number, SeedPerson>();
  credits = new Map<string, SeedCredit[]>();
  catalog = new Map<string, CatalogTitle>();
  catalogStatuses = new Map<string, string>();
  ineligibleTitles = new Set<string>();
  states = new Map<string, LibraryState>();
  follows: FollowRow[] = [];
  private seq = 0;

  addPerson(person: SeedPerson, credits: SeedCredit[] = []): void {
    this.people.set(person.tmdbId, person);
    this.credits.set(person.personId, credits);
  }

  addCatalogTitle(
    mediaType: MediaType,
    tmdbId: number,
    title: Partial<CatalogTitle> = {},
    options: { status?: string; isEligible?: boolean } = {},
  ): void {
    if (options.status !== undefined) {
      this.catalogStatuses.set(titleKey(mediaType, tmdbId), options.status);
    }
    if (options.isEligible === false) {
      this.ineligibleTitles.add(titleKey(mediaType, tmdbId));
    }
    this.catalog.set(titleKey(mediaType, tmdbId), {
      mediaItemId: `media-${mediaType}-${tmdbId}`,
      title: `Catalog ${tmdbId}`,
      slug: `catalog-${tmdbId}`,
      posterPath: null,
      releaseDate: '2020-01-01',
      ...title,
    });
  }

  setState(userId: string, mediaType: MediaType, tmdbId: number, state: LibraryState): void {
    this.states.set(`${userId}|${titleKey(mediaType, tmdbId)}`, state);
  }

  nextSeq(): number {
    this.seq += 1;
    return this.seq;
  }

  catalogOf(mediaType: MediaType, tmdbId: number): CatalogTitle | null {
    return this.catalog.get(titleKey(mediaType, tmdbId)) ?? null;
  }

  isEligible(mediaType: MediaType, tmdbId: number): boolean {
    return !this.ineligibleTitles.has(titleKey(mediaType, tmdbId));
  }

  catalogStatusOf(mediaType: MediaType, tmdbId: number): string | null {
    return this.catalogStatuses.get(titleKey(mediaType, tmdbId)) ?? null;
  }

  stateOf(userId: string, mediaType: MediaType, tmdbId: number): LibraryState | null {
    return this.states.get(`${userId}|${titleKey(mediaType, tmdbId)}`) ?? null;
  }

  personById(personId: string): SeedPerson | undefined {
    return [...this.people.values()].find((person) => person.personId === personId);
  }

  clear(): void {
    this.people.clear();
    this.credits.clear();
    this.catalog.clear();
    this.catalogStatuses.clear();
    this.ineligibleTitles.clear();
    this.states.clear();
    this.follows = [];
  }
}

export class InMemoryPersonFollowRepository implements IPersonFollowRepository {
  constructor(private readonly store: InMemoryPeopleStore) {}

  async isFollowed(personId: string): Promise<boolean> {
    return this.store.follows.some((follow) => follow.personId === personId);
  }

  async findPersonRef(tmdbId: number): Promise<PersonRef | null> {
    const person = this.store.people.get(tmdbId);
    return person && !person.isAdult
      ? {
          personId: person.personId,
          tmdbId,
          knownForDepartment: person.knownForDepartment,
          baselineAt: person.baselineAt,
        }
      : null;
  }

  async upsert(
    userId: string,
    personId: string,
    notifyGroups?: CreditGroup[] | null,
  ): Promise<PersonFollow> {
    const existing = this.store.follows.find((f) => f.userId === userId && f.personId === personId);
    if (existing) {
      if (notifyGroups !== undefined) {
        existing.notifyGroups = notifyGroups;
      }
      return existing;
    }
    const created = {
      userId,
      personId,
      notifyGroups: notifyGroups ?? null,
      createdAt: new Date(),
      seq: this.store.nextSeq(),
    };
    this.store.follows.push(created);
    return created;
  }

  async remove(userId: string, personTmdbId: number): Promise<void> {
    const person = this.store.people.get(personTmdbId);
    this.store.follows = this.store.follows.filter(
      (f) => !(f.userId === userId && f.personId === person?.personId),
    );
  }

  private newestFirst(userId: string): FollowRow[] {
    return this.store.follows
      .filter((f) => f.userId === userId && !this.store.personById(f.personId)?.isAdult)
      .sort((a, b) => b.seq - a.seq);
  }

  async findPage(userId: string, page: PageRequest): Promise<Page<FollowedPersonRecord>> {
    const rows = this.newestFirst(userId);
    return {
      total: rows.length,
      items: rows.slice(page.offset, page.offset + page.limit).map((follow) => {
        const person = this.store.personById(follow.personId) as SeedPerson;
        return {
          personId: person.personId,
          tmdbId: person.tmdbId,
          name: person.name,
          profilePath: person.profilePath,
          knownForDepartment: person.knownForDepartment,
          notifyGroups: follow.notifyGroups,
          followedAt: follow.createdAt,
        };
      }),
    };
  }

  async findSettings(userId: string, personTmdbId: number): Promise<PersonFollowSettings | null> {
    const follow = this.newestFirst(userId).find(
      (candidate) => this.store.personById(candidate.personId)?.tmdbId === personTmdbId,
    );
    return follow === undefined
      ? null
      : { tmdbId: personTmdbId, notifyGroups: follow.notifyGroups, followedAt: follow.createdAt };
  }

  async findTmdbIds(userId: string): Promise<number[]> {
    return this.newestFirst(userId).map(
      (follow) => (this.store.personById(follow.personId) as SeedPerson).tmdbId,
    );
  }
}

export class InMemoryPersonLibraryRepository implements IPersonLibraryRepository {
  constructor(private readonly store: InMemoryPeopleStore) {}

  async findCredits(userId: string, personId: string): Promise<PersonLibraryCredit[]> {
    return (this.store.credits.get(personId) ?? []).map((credit) => {
      const catalogTitle = this.store.catalogOf(credit.mediaType, credit.titleTmdbId);
      return {
        mediaType: credit.mediaType,
        titleTmdbId: credit.titleTmdbId,
        creditGroups: credit.creditGroups,
        releaseDate: credit.releaseDate,
        episodeCount: credit.episodeCount ?? null,
        character: credit.character ?? null,
        billingOrder: credit.billingOrder ?? null,
        voteCount: credit.voteCount ?? null,
        voteAverage: credit.voteAverage ?? null,
        knownForRank: credit.knownForRank ?? null,
        catalogTitle,
        isEligible: this.store.isEligible(credit.mediaType, credit.titleTmdbId),
        state: catalogTitle
          ? this.store.stateOf(userId, credit.mediaType, credit.titleTmdbId)
          : null,
      };
    });
  }

  async findSummaries(
    userId: string,
    personTmdbIds: number[],
    today: string,
  ): Promise<Map<number, PersonLibrarySummary>> {
    const summaries = new Map<number, PersonLibrarySummary>();
    for (const tmdbId of personTmdbIds) {
      const person = this.store.people.get(tmdbId);
      if (!person) continue;
      const credits = await this.findCredits(userId, person.personId);
      const counted = credits.filter((c) => isCountedCredit(c, today));
      summaries.set(tmdbId, {
        totals: {
          total: counted.length,
          inCatalog: counted.filter((c) => c.catalogTitle !== null).length,
          seen: counted.filter(
            (c) => c.state !== null && SEEN_LIBRARY_STATES[c.mediaType].includes(c.state),
          ).length,
        },
        groups: computeGroupProgress(credits, today),
      });
    }
    return summaries;
  }

  private catalogMediaOf(mediaType: MediaType, titleTmdbId: number): CatalogMediaRef | null {
    const catalogTitle = this.store.catalogOf(mediaType, titleTmdbId);
    return catalogTitle === null ? null : { id: catalogTitle.mediaItemId, slug: catalogTitle.slug };
  }

  async findUpcomingCandidates(
    userId: string,
    today: string,
    personTmdbIds: number[] | null,
  ): Promise<UpcomingCreditCandidate[]> {
    const candidates: UpcomingCreditCandidate[] = [];
    for (const follow of this.store.follows.filter((f) => f.userId === userId)) {
      const person = this.store.personById(follow.personId) as SeedPerson;
      if (person.isAdult) continue;
      if (personTmdbIds !== null && !personTmdbIds.includes(person.tmdbId)) continue;
      for (const credit of this.store.credits.get(person.personId) ?? []) {
        const upcoming = isUpcomingCredit(
          {
            releaseDate: credit.releaseDate,
            isBaseline: credit.isBaseline ?? false,
            catalogStatus: this.store.catalogStatusOf(credit.mediaType, credit.titleTmdbId),
          },
          today,
        );
        if (!upcoming) continue;
        candidates.push({
          personTmdbId: person.tmdbId,
          personName: person.name,
          personProfilePath: person.profilePath,
          notifyGroups: follow.notifyGroups,
          mediaType: credit.mediaType,
          titleTmdbId: credit.titleTmdbId,
          creditGroups: credit.creditGroups,
          character: credit.character ?? null,
          title: credit.title,
          posterPath: null,
          releaseDate: credit.releaseDate,
          popularity: credit.popularity ?? null,
          catalogMedia: this.catalogMediaOf(credit.mediaType, credit.titleTmdbId),
        });
      }
    }
    return candidates;
  }
}

export class RecordingPersonSyncQueue implements IPersonSyncQueuePort {
  readonly calls: Array<{ tmdbId: number; reason: PersonSyncReason }> = [];

  async enqueueSync(tmdbId: number, reason: PersonSyncReason): Promise<void> {
    this.calls.push({ tmdbId, reason });
  }
}
