import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { type Visitor } from '@/common/types/visitor.types';
import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { NotFoundException } from '@/common/exceptions';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PERSON_CREDITS_SORT } from '@/modules/people/domain/constants/person-page.constants';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonCreditView } from '@/modules/people/domain/types/person-read.types';

import { PersonPageService } from './person-page.service';

const NOW = new Date('2026-12-09T22:30:00.000Z');
const TODAY = '2026-12-09';

const person = (overrides: Partial<Person> = {}): Person => ({
  id: 'p1',
  tmdbId: 287,
  imdbId: null,
  name: 'Brad Pitt',
  alsoKnownAs: [],
  profilePath: null,
  knownForDepartment: 'Acting',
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
  syncRetryAt: null,
  ...overrides,
});

const view = (titleTmdbId: number): PersonCreditView => ({
  credit: {
    mediaType: MediaType.MOVIE,
    titleTmdbId,
    creditGroups: [CREDIT_GROUP.ACTING],
    jobs: [],
    character: null,
    title: `T${titleTmdbId}`,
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
  },
  media: null,
  status: null,
  isUpcoming: false,
});

const groups = [
  { group: CREDIT_GROUP.ACTING, total: 10, movies: 8, shows: 2, upcoming: 1 },
  { group: CREDIT_GROUP.DIRECTING, total: 3, movies: 3, shows: 0, upcoming: 0 },
];

const visitorOf = (kind: VisitorKind, clientIp: string | null = null): Visitor => ({
  kind,
  clientIp,
});

describe('PersonPageService', () => {
  const setup = (stored: Person | null = person()) => {
    const repository = {
      findByTmdbId: jest.fn().mockResolvedValue(stored),
      listGroupSummaries: jest.fn().mockResolvedValue(groups),
      listComingUp: jest.fn().mockResolvedValue([view(1)]),
      listKnownFor: jest.fn().mockResolvedValue([view(2)]),
      listCredits: jest.fn().mockResolvedValue({ items: [view(3)], hasMore: true }),
    };
    const enrichment = { refreshForView: jest.fn(async (input: Person) => input) };
    const clock = { now: () => NOW };
    const service = new PersonPageService(repository, enrichment, clock);
    return { service, repository, enrichment };
  };

  describe('getPage', () => {
    it('throws a PERSON_NOT_FOUND 404 for an unknown person without refreshing', async () => {
      const { service, enrichment, repository } = setup(null);

      const error = await service
        .getPage(1, visitorOf(VISITOR_KIND.HUMAN))
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as NotFoundException).code).toBe(ErrorCode.PERSON_NOT_FOUND);
      expect(enrichment.refreshForView).not.toHaveBeenCalled();
      expect(repository.listGroupSummaries).not.toHaveBeenCalled();
    });

    it('throws PERSON_NOT_FOUND for an adult person without refreshing or reading credits', async () => {
      const { service, enrichment, repository } = setup(person({ isAdult: true }));

      await expect(service.getPage(287, visitorOf(VISITOR_KIND.HUMAN))).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
      expect(enrichment.refreshForView).not.toHaveBeenCalled();
      expect(repository.listGroupSummaries).not.toHaveBeenCalled();
    });

    it('throws PERSON_NOT_FOUND when the refresh reveals an adult person', async () => {
      const { service, enrichment, repository } = setup();
      enrichment.refreshForView.mockResolvedValue(person({ isAdult: true }));

      await expect(service.getPage(287, visitorOf(VISITOR_KIND.HUMAN))).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
      expect(repository.listGroupSummaries).not.toHaveBeenCalled();
    });

    it('refreshes the stored person before reading and uses the refreshed one', async () => {
      const { service, enrichment, repository } = setup();
      enrichment.refreshForView.mockResolvedValue(person({ id: 'p1', name: 'Refreshed' }));

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(enrichment.refreshForView).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'p1' }),
        visitorOf(VISITOR_KIND.HUMAN),
      );
      expect(page.person.name).toBe('Refreshed');
      expect(repository.listGroupSummaries.mock.invocationCallOrder[0]).toBeGreaterThan(
        enrichment.refreshForView.mock.invocationCallOrder[0],
      );
    });

    it('tells the refresh who is looking', async () => {
      const { service, enrichment } = setup();

      await service.getPage(287, visitorOf(VISITOR_KIND.AI_TRAINING));

      expect(enrichment.refreshForView).toHaveBeenCalledWith(
        expect.anything(),
        visitorOf(VISITOR_KIND.AI_TRAINING),
      );
    });

    it('serves the stored person when the refresh fails', async () => {
      const { service, enrichment } = setup();
      jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      enrichment.refreshForView.mockRejectedValue(new Error('TMDB timeout'));

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(page.person.name).toBe('Brad Pitt');
      expect(page.groups).toBe(groups);
    });

    it('assembles groups, highlights and the first 24 credits of the default group', async () => {
      const { service, repository } = setup();

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(page.groups).toBe(groups);
      expect(page.defaultGroup).toBe(CREDIT_GROUP.ACTING);
      expect(page.comingUp).toHaveLength(1);
      expect(page.knownFor).toHaveLength(1);
      expect(page.credits).toEqual({ items: [view(3)], hasMore: true });
      expect(repository.listComingUp).toHaveBeenCalledWith('p1', TODAY);
      expect(repository.listCredits).toHaveBeenCalledWith(
        'p1',
        {
          group: CREDIT_GROUP.ACTING,
          upcoming: false,
          sort: PERSON_CREDITS_SORT.NEWEST,
          limit: 24,
          offset: 0,
        },
        TODAY,
      );
    });

    it('uses the largest group when the known-for department has no credit group', async () => {
      const { service } = setup(person({ knownForDepartment: 'Sound' }));

      expect((await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN))).defaultGroup).toBe(
        CREDIT_GROUP.ACTING,
      );
    });

    it('returns an empty page body for a person without credits', async () => {
      const { service, repository } = setup();
      repository.listGroupSummaries.mockResolvedValue([]);

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(page.defaultGroup).toBeNull();
      expect(page.credits).toEqual({ items: [], hasMore: false });
      expect(repository.listCredits).not.toHaveBeenCalled();
    });
  });

  describe('getCredits', () => {
    const request = {
      upcoming: false,
      sort: PERSON_CREDITS_SORT.OLDEST,
      limit: 10,
      offset: 20,
    };

    it('throws PERSON_NOT_FOUND for an unknown person', async () => {
      const { service } = setup(null);

      await expect(service.getCredits(1, request)).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
    });

    it('throws PERSON_NOT_FOUND for an adult person', async () => {
      const { service, repository } = setup(person({ isAdult: true }));

      await expect(service.getCredits(287, request)).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
      expect(repository.listCredits).not.toHaveBeenCalled();
    });

    it('does not refresh the person', async () => {
      const { service, enrichment } = setup();

      await service.getCredits(287, request);

      expect(enrichment.refreshForView).not.toHaveBeenCalled();
    });

    it('passes the requested group and filters through', async () => {
      const { service, repository } = setup();

      const result = await service.getCredits(287, {
        ...request,
        group: CREDIT_GROUP.DIRECTING,
        type: MediaType.SHOW,
        decade: 2010,
      });

      expect(result.group).toBe(CREDIT_GROUP.DIRECTING);
      expect(repository.listGroupSummaries).not.toHaveBeenCalled();
      expect(repository.listCredits).toHaveBeenCalledWith(
        'p1',
        { ...request, group: CREDIT_GROUP.DIRECTING, type: MediaType.SHOW, decade: 2010 },
        TODAY,
      );
    });

    it('falls back to the default group of the person', async () => {
      const { service, repository } = setup(person({ knownForDepartment: 'Directing' }));

      const result = await service.getCredits(287, request);

      expect(result.group).toBe(CREDIT_GROUP.DIRECTING);
      expect(repository.listCredits).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ group: CREDIT_GROUP.DIRECTING }),
        TODAY,
      );
    });

    it('returns an empty page when there is no group to default to', async () => {
      const { service, repository } = setup();
      repository.listGroupSummaries.mockResolvedValue([]);

      expect(await service.getCredits(287, request)).toEqual({
        group: null,
        items: [],
        hasMore: false,
        isStub: true,
      });
    });

    it('reports a synced person as not a stub', async () => {
      const { service } = setup(person({ detailsSyncedAt: new Date('2026-12-01T00:00:00Z') }));

      expect((await service.getCredits(287, request)).isStub).toBe(false);
    });
  });
});
