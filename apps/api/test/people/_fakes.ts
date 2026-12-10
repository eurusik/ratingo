import { MediaType } from '../../src/common/enums/media-type.enum';
import {
  CREDIT_GROUP,
  type CreditGroup,
} from '../../src/modules/people/domain/constants/credit-group';
import { KNOWN_FOR_LIMIT } from '../../src/modules/people/domain/constants/known-for.constants';
import {
  PERSON_CREDITS_DECADE,
  PERSON_CREDITS_SORT,
  PERSON_PAGE_LIMITS,
} from '../../src/modules/people/domain/constants/person-page.constants';
import { type Person } from '../../src/modules/people/domain/entities/person';
import { type PersonCredit } from '../../src/modules/people/domain/entities/person-credit';
import { isUpcomingCredit } from '../../src/modules/people/domain/policies/upcoming-credit.policy';
import { type IPersonReadRepository } from '../../src/modules/people/domain/repositories/person-read.repository.interface';
import {
  type PersonCreditsFilter,
  type PersonCreditsSlice,
  type PersonCreditView,
  type PersonGroupSummary,
  type PersonLinkedMedia,
} from '../../src/modules/people/domain/types/person-read.types';

export interface LinkedTitle {
  media: PersonLinkedMedia;
  status: string | null;
}

export function buildPerson(overrides: Partial<Person> = {}): Person {
  return {
    id: 'person-1',
    tmdbId: 287,
    imdbId: 'nm0000093',
    name: 'Brad Pitt',
    alsoKnownAs: [],
    profilePath: '/face.jpg',
    knownForDepartment: 'Acting',
    biography: 'Біографія',
    biographyLanguage: 'uk',
    biographySource: 'tmdb',
    biographySourceUrl: null,
    birthday: '1963-12-18',
    deathday: null,
    placeOfBirth: 'Shawnee, Oklahoma, USA',
    gender: 2,
    popularity: 20,
    isAdult: false,
    externalIds: {},
    detailsSyncedAt: new Date('2026-12-01T00:00:00.000Z'),
    creditsSyncedAt: null,
    baselineAt: null,
    tmdbGoneAt: null,
    syncRetryAt: null,
    ...overrides,
  };
}

export function buildCredit(
  titleTmdbId: number,
  overrides: Partial<PersonCredit> = {},
): PersonCredit {
  return {
    mediaType: MediaType.MOVIE,
    titleTmdbId,
    creditGroups: [CREDIT_GROUP.ACTING],
    jobs: [],
    character: null,
    title: `Title ${titleTmdbId}`,
    originalTitle: null,
    posterPath: null,
    releaseDate: null,
    episodeCount: null,
    billingOrder: null,
    genreIds: [],
    voteCount: null,
    voteAverage: null,
    popularity: null,
    knownForRank: null,
    isBaseline: false,
    ...overrides,
  };
}

const titleKey = (credit: Pick<PersonCredit, 'mediaType' | 'titleTmdbId'>) =>
  `${credit.mediaType}_${credit.titleTmdbId}`;

const byDate = (a: PersonCredit, b: PersonCredit, direction: 1 | -1) =>
  a.releaseDate === b.releaseDate
    ? 0
    : direction * ((a.releaseDate as string) < (b.releaseDate as string) ? -1 : 1);

const byVotes = (a: PersonCredit, b: PersonCredit) => (b.voteCount ?? -1) - (a.voteCount ?? -1);

const compareCredits =
  (sort: PersonCreditsFilter['sort'], linked: (credit: PersonCredit) => LinkedTitle | undefined) =>
  (a: PersonCredit, b: PersonCredit) => {
    if ((a.releaseDate === null) !== (b.releaseDate === null)) {
      return a.releaseDate === null ? 1 : -1;
    }
    const primary =
      sort === PERSON_CREDITS_SORT.TOP
        ? byCatalogThenQuality(linked(a), linked(b)) || byVotes(a, b)
        : a.releaseDate === null
          ? 0
          : byDate(a, b, sort === PERSON_CREDITS_SORT.OLDEST ? 1 : -1);
    return primary !== 0 ? primary : titleKey(a).localeCompare(titleKey(b));
  };

const byCatalogThenQuality = (a: LinkedTitle | undefined, b: LinkedTitle | undefined) => {
  if ((a === undefined) !== (b === undefined)) return a === undefined ? 1 : -1;
  return (b?.media.stats.qualityScore ?? -1) - (a?.media.stats.qualityScore ?? -1);
};

export class InMemoryPersonReadRepository implements IPersonReadRepository {
  private readonly peopleByTmdbId = new Map<number, Person>();
  private readonly creditsByPerson = new Map<string, PersonCredit[]>();
  private readonly linkedTitles = new Map<string, LinkedTitle>();

  seedPerson(person: Person, credits: PersonCredit[]): void {
    this.peopleByTmdbId.set(person.tmdbId, person);
    this.creditsByPerson.set(person.id, credits);
  }

  seedLinkedTitle(mediaType: MediaType, titleTmdbId: number, linked: LinkedTitle): void {
    this.linkedTitles.set(titleKey({ mediaType, titleTmdbId }), linked);
  }

  async findByTmdbId(tmdbId: number): Promise<Person | null> {
    return this.peopleByTmdbId.get(tmdbId) ?? null;
  }

  async listGroupSummaries(personId: string, today: string): Promise<PersonGroupSummary[]> {
    const credits = this.creditsOf(personId);
    return Object.values(CREDIT_GROUP).flatMap((group: CreditGroup) => {
      const inGroup = credits.filter((credit) => credit.creditGroups.includes(group));
      return inGroup.length === 0
        ? []
        : [
            {
              group,
              total: inGroup.length,
              movies: inGroup.filter((credit) => credit.mediaType === MediaType.MOVIE).length,
              shows: inGroup.filter((credit) => credit.mediaType === MediaType.SHOW).length,
              upcoming: inGroup.filter((credit) => this.isUpcoming(credit, today)).length,
            },
          ];
    });
  }

  async listCredits(
    personId: string,
    filter: PersonCreditsFilter,
    today: string,
  ): Promise<PersonCreditsSlice> {
    const decadeStart =
      filter.decade === undefined
        ? undefined
        : Math.floor(filter.decade / PERSON_CREDITS_DECADE.YEARS) * PERSON_CREDITS_DECADE.YEARS;
    const matching = this.creditsOf(personId)
      .filter((credit) => credit.creditGroups.includes(filter.group))
      .filter((credit) => filter.type === undefined || credit.mediaType === filter.type)
      .filter(
        (credit) =>
          decadeStart === undefined ||
          (credit.releaseDate !== null &&
            credit.releaseDate >= `${decadeStart}-01-01` &&
            credit.releaseDate < `${decadeStart + PERSON_CREDITS_DECADE.YEARS}-01-01`),
      )
      .filter((credit) => !filter.upcoming || this.isUpcoming(credit, today))
      .sort(compareCredits(filter.sort, (credit) => this.linkedTitles.get(titleKey(credit))));
    const page = matching.slice(filter.offset, filter.offset + filter.limit);
    return {
      items: page.map((credit) => this.toView(credit, today)),
      hasMore: matching.length > filter.offset + filter.limit,
    };
  }

  async listComingUp(personId: string, today: string): Promise<PersonCreditView[]> {
    return this.creditsOf(personId)
      .filter((credit) => this.isUpcoming(credit, today))
      .sort(compareCredits(PERSON_CREDITS_SORT.OLDEST, () => undefined))
      .slice(0, PERSON_PAGE_LIMITS.COMING_UP)
      .map((credit) => this.toView(credit, today));
  }

  async listKnownFor(personId: string, today: string): Promise<PersonCreditView[]> {
    return this.creditsOf(personId)
      .filter((credit) => credit.knownForRank !== null)
      .sort((a, b) => (a.knownForRank as number) - (b.knownForRank as number))
      .slice(0, KNOWN_FOR_LIMIT)
      .map((credit) => this.toView(credit, today));
  }

  private creditsOf(personId: string): PersonCredit[] {
    return this.creditsByPerson.get(personId) ?? [];
  }

  private isUpcoming(credit: PersonCredit, today: string): boolean {
    const catalogStatus = this.linkedTitles.get(titleKey(credit))?.status ?? null;
    return isUpcomingCredit({ ...credit, catalogStatus }, today);
  }

  private toView(credit: PersonCredit, today: string): PersonCreditView {
    const linked = this.linkedTitles.get(titleKey(credit));
    return {
      credit,
      media: linked?.media ?? null,
      status: linked?.status ?? null,
      isUpcoming: this.isUpcoming(credit, today),
    };
  }
}
