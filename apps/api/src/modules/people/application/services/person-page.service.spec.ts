import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { type Visitor } from '@/common/types/visitor.types';
import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { NotFoundException } from '@/common/exceptions';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PERSON_CREDITS_SORT } from '@/modules/people/domain/constants/person-page.constants';
import { type Person, type PersonStub } from '@/modules/people/domain/entities/person';
import { type PersonDocumentProfile } from '@/modules/people/domain/entities/person-document';
import { type PersonCreditView } from '@/modules/people/domain/types/person-read.types';

import { type PeopleDocsReadMode } from '@/modules/people/domain/constants/person-document.constants';
import {
  InMemoryPersonDocumentRepository,
  peopleDocsSettingsOf,
  RecordingPersonDocumentMetrics,
} from '@/modules/people/testing/person-document-fakes.testing';

import { PersonDocShadowService } from './person-doc-shadow.service';
import { PersonFilmographyReader } from './person-filmography.reader';
import { PersonPageService } from './person-page.service';
import { type PersonStubShadowService } from './person-stub-shadow.service';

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
  const setup = (
    stored: Person | null = person(),
    readMode: PeopleDocsReadMode = 'off',
    identity: PersonStub | null = null,
  ) => {
    const repository = {
      findByTmdbId: jest.fn().mockResolvedValue(stored),
      listGroupSummaries: jest.fn().mockResolvedValue(groups),
      listComingUp: jest.fn().mockResolvedValue([view(1)]),
      listKnownFor: jest.fn().mockResolvedValue([view(2)]),
      listCredits: jest.fn().mockResolvedValue({ items: [view(3)], hasMore: true }),
    };
    const enrichment = { refreshForView: jest.fn(async (input: Person) => input) };
    const clock = { now: () => NOW };
    const catalog = {
      findTitles: jest.fn().mockResolvedValue(new Map()),
      findLibraryTitles: jest.fn().mockResolvedValue(new Map()),
    };
    const documents = new InMemoryPersonDocumentRepository();
    const metrics = new RecordingPersonDocumentMetrics();
    const settings = peopleDocsSettingsOf({ readMode, shadowSample: 1 });
    const shadow = new PersonDocShadowService(settings, metrics, () => 0);
    const titleCredits = {
      findByMediaItemId: jest.fn(),
      findFullCreditPeople: jest.fn(),
      findPage: jest.fn(),
      findCreditedIdentity: jest.fn().mockResolvedValue(identity),
    };
    const stubShadow = { compareInBackground: jest.fn() };
    const service = new PersonPageService(
      repository,
      enrichment,
      clock,
      documents,
      new PersonFilmographyReader(repository, catalog),
      shadow,
      settings,
      { findIdentity: titleCredits.findCreditedIdentity } as never,
      stubShadow as unknown as PersonStubShadowService,
    );
    return {
      service,
      repository,
      enrichment,
      documents,
      metrics,
      catalog,
      titleCredits,
      stubShadow,
    };
  };

  describe('a credited person without a people row', () => {
    const identity: PersonStub = { tmdbId: 9001, name: 'Never Opened', profilePath: '/n.jpg' };

    it('serves the filling page from the credit when the first sync is not possible', async () => {
      const { service, enrichment, repository } = setup(null, 'off', identity);

      const page = await service.getPage(9001, visitorOf(VISITOR_KIND.HUMAN));

      expect(enrichment.refreshForView).toHaveBeenCalledWith(
        expect.objectContaining({ tmdbId: 9001, name: 'Never Opened', detailsSyncedAt: null }),
        visitorOf(VISITOR_KIND.HUMAN),
      );
      expect(page.person).toMatchObject({ name: 'Never Opened', profilePath: '/n.jpg' });
      expect(page.person.detailsSyncedAt).toBeNull();
      expect(page).toMatchObject({
        groups: [],
        comingUp: [],
        knownFor: [],
        defaultGroup: null,
        credits: { items: [], hasMore: false },
      });
      expect(repository.listGroupSummaries).not.toHaveBeenCalled();
    });

    it('serves the synced person when the first view syncs', async () => {
      const { service, enrichment, repository } = setup(null, 'off', identity);
      const synced = person({
        id: 'p9',
        tmdbId: 9001,
        name: 'Never Opened',
        detailsSyncedAt: NOW,
        creditsSyncedAt: NOW,
        baselineAt: NOW,
      });
      enrichment.refreshForView.mockResolvedValueOnce(synced);

      const page = await service.getPage(9001, visitorOf(VISITOR_KIND.HUMAN));

      expect(page.person).toBe(synced);
      expect(repository.listGroupSummaries).toHaveBeenCalledWith('p9', TODAY);
    });

    it('answers 404 when TMDB reports an adult person on the first sync', async () => {
      const { service, enrichment } = setup(null, 'off', identity);
      enrichment.refreshForView.mockResolvedValueOnce(
        person({ id: 'p9', tmdbId: 9001, isAdult: true, detailsSyncedAt: NOW }),
      );

      await expect(service.getPage(9001, visitorOf(VISITOR_KIND.HUMAN))).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
    });

    it('serves the credits endpoint empty and marked as a stub', async () => {
      const { service, repository } = setup(null, 'off', identity);

      const result = await service.getCredits(9001, {
        group: CREDIT_GROUP.ACTING,
        upcoming: false,
        sort: PERSON_CREDITS_SORT.NEWEST,
        limit: 24,
        offset: 0,
      });

      expect(result).toEqual({
        group: CREDIT_GROUP.ACTING,
        isStub: true,
        items: [],
        hasMore: false,
      });
      expect(repository.listCredits).not.toHaveBeenCalled();
    });

    it.each(['off', 'shadow', 'on'] as const)(
      'serves the page from the credit with documents %p',
      async (readMode) => {
        const { service } = setup(null, readMode, identity);

        const page = await service.getPage(9001, visitorOf(VISITOR_KIND.OTHER_BOT));

        expect(page.person.name).toBe('Never Opened');
        expect(page.groups).toEqual([]);
      },
    );

    it('still answers 404 for a person nobody is credited as', async () => {
      const { service, titleCredits } = setup(null, 'off', null);

      await expect(service.getPage(1, visitorOf(VISITOR_KIND.HUMAN))).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
      expect(titleCredits.findCreditedIdentity).toHaveBeenCalledWith(1);
    });
  });

  describe('getPage', () => {
    it('hands the stored person to the stub shadow before refreshing it', async () => {
      const stored = person();
      const { service, stubShadow } = setup(stored);

      await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(stubShadow.compareInBackground).toHaveBeenCalledWith(stored);
    });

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

  describe('reading documents', () => {
    const SYNCED = new Date('2026-12-01T00:00:00.000Z');
    const flush = () => new Promise((resolve) => setImmediate(resolve));

    const documentOf = (
      credits: PersonCreditView['credit'][],
      profile: Partial<PersonDocumentProfile> = {},
    ) => ({
      tmdbId: 287,
      fetchedAt: SYNCED,
      document: {
        profile: {
          biography: 'Біографія з документа',
          biographyLanguage: 'uk',
          biographySource: null,
          biographySourceUrl: null,
          alsoKnownAs: [],
          knownForDepartment: 'Acting',
          birthday: '1963-12-18',
          deathday: null,
          placeOfBirth: 'Shawnee',
          ...profile,
        },
        credits,
      },
    });

    const synced = person({ detailsSyncedAt: SYNCED, creditsSyncedAt: SYNCED });

    it('answers from the document and one catalog read when reads are on', async () => {
      const { service, repository, documents, catalog } = setup(synced, 'on');
      documents.documents.set(287, documentOf([view(1).credit, view(2).credit]));

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(page.person.biography).toBe('Біографія з документа');
      expect(page.groups).toEqual([
        { group: CREDIT_GROUP.ACTING, total: 2, movies: 2, shows: 0, upcoming: 2 },
      ]);
      expect(page.credits.items.map((item) => item.credit.titleTmdbId)).toEqual([1, 2]);
      expect(catalog.findTitles).toHaveBeenCalledTimes(1);
      expect(repository.listGroupSummaries).not.toHaveBeenCalled();
      expect(repository.listCredits).not.toHaveBeenCalled();
    });

    it('marks the document seen for people and search engines, never for AI training bots', async () => {
      const { service, documents } = setup(synced, 'on');
      documents.documents.set(287, documentOf([]));

      await service.getPage(287, visitorOf(VISITOR_KIND.AI_TRAINING));
      await flush();
      expect(documents.seen.size).toBe(0);

      await service.getPage(287, visitorOf(VISITOR_KIND.SEARCH));
      await flush();
      expect(documents.seen.get(287)).toEqual(NOW);
    });

    it('treats a person without a document or rows as never synced, then reads the new document', async () => {
      const { service, enrichment, documents } = setup(synced, 'on');
      enrichment.refreshForView.mockImplementation(async (input: Person) => {
        documents.documents.set(287, documentOf([view(5).credit]));
        return { ...input, creditsSyncedAt: NOW };
      });

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(enrichment.refreshForView.mock.calls[0][0].creditsSyncedAt).toBeNull();
      expect(page.credits.items.map((item) => item.credit.titleTmdbId)).toEqual([5]);
    });

    it('reads a document another sync wrote while this view lost the race', async () => {
      const { service, documents, enrichment } = setup(synced, 'on');
      enrichment.refreshForView.mockImplementation(async (input: Person) => {
        documents.documents.set(287, documentOf([view(8).credit]));
        return input;
      });

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(page.credits.items.map((item) => item.credit.titleTmdbId)).toEqual([8]);
    });

    it('syncs a person left without rows by documents once reads are back on rows', async () => {
      const { service, enrichment } = setup(synced, 'off');

      await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(enrichment.refreshForView.mock.calls[0][0].creditsSyncedAt).toBeNull();
    });

    it('reads rows for a followed person whose document is missing', async () => {
      const { service, repository, enrichment } = setup(
        person({ ...synced, baselineAt: SYNCED }),
        'on',
      );

      await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(enrichment.refreshForView.mock.calls[0][0].creditsSyncedAt).toEqual(SYNCED);
      expect(repository.listGroupSummaries).toHaveBeenCalled();
    });

    it('takes freshness from the document when the eviction cleared the sync time', async () => {
      const { service, enrichment, documents } = setup(person({ detailsSyncedAt: SYNCED }), 'on');
      documents.documents.set(287, documentOf([]));

      await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));

      expect(enrichment.refreshForView.mock.calls[0][0].creditsSyncedAt).toEqual(SYNCED);
    });

    it('answers the credits endpoint from the document', async () => {
      const { service, repository, documents } = setup(synced, 'on');
      documents.documents.set(287, documentOf([view(1).credit, view(2).credit]));

      const result = await service.getCredits(287, {
        upcoming: false,
        sort: PERSON_CREDITS_SORT.NEWEST,
        limit: 1,
        offset: 0,
      });

      expect(result).toMatchObject({ group: CREDIT_GROUP.ACTING, hasMore: true });
      expect(repository.listCredits).not.toHaveBeenCalled();
    });

    it('reads the document of a person left without rows by reads on, after a rollback', async () => {
      const { service, repository, documents, enrichment } = setup(synced, 'off');
      documents.documents.set(287, documentOf([view(4).credit]));

      const page = await service.getPage(287, visitorOf(VISITOR_KIND.OTHER_BOT));

      expect(enrichment.refreshForView.mock.calls[0][0].creditsSyncedAt).toBeNull();
      expect(page.credits.items.map((item) => item.credit.titleTmdbId)).toEqual([4]);
      expect(repository.listCredits).not.toHaveBeenCalled();
    });

    describe('in shadow mode', () => {
      const withRows = person({ ...synced, baselineAt: SYNCED });

      it('answers from rows and records a match for an identical document', async () => {
        const { service, repository, documents, metrics } = setup(withRows, 'shadow');
        repository.listGroupSummaries.mockResolvedValue([]);
        repository.listComingUp.mockResolvedValue([]);
        repository.listKnownFor.mockResolvedValue([]);
        documents.documents.set(
          287,
          documentOf([], {
            biography: null,
            biographyLanguage: null,
            birthday: null,
            placeOfBirth: null,
          }),
        );

        const page = await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));
        await flush();

        expect(page.person.biography).toBeNull();
        expect(metrics.shadow).toEqual(['page:match']);
      });

      it('records a mismatch and logs the person and field', async () => {
        const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const { service, documents, metrics } = setup(withRows, 'shadow');
        documents.documents.set(287, documentOf([view(1).credit]));

        await service.getPage(287, visitorOf(VISITOR_KIND.HUMAN));
        await flush();

        expect(metrics.shadow).toEqual(['page:mismatch']);
        expect(warn).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'people.doc.shadow_mismatch',
            tmdbId: 287,
            field: 'profile',
          }),
        );
        warn.mockRestore();
      });

      it('counts a missing document and still answers from rows', async () => {
        const { service, metrics } = setup(withRows, 'shadow');

        const result = await service.getCredits(287, {
          upcoming: false,
          sort: PERSON_CREDITS_SORT.NEWEST,
          limit: 24,
          offset: 0,
        });
        await flush();

        expect(result.items).toHaveLength(1);
        expect(metrics.shadow).toEqual(['credits:doc_missing']);
      });
    });
  });
});
