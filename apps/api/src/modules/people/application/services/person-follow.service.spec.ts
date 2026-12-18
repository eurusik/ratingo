import { ErrorCode } from '@/common/enums/error-code.enum';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { type PersonRef } from '@/modules/people/domain/entities/followed-person';
import { PERSON_SYNC_REASON } from '@/modules/people/domain/ports/person-sync-queue.port';
import { type IPersonFollowRepository } from '@/modules/people/domain/repositories/person-follow.repository.interface';
import { type IPersonLibraryRepository } from '@/modules/people/domain/repositories/person-library.repository.interface';
import { upcomingCandidate } from '@/modules/people/domain/testing/person-library-fixtures.testing';
import { PersonNotFoundException } from '../exceptions/person-not-found.exception';

import {
  PEOPLE_DOCS_READ_MODE,
  type PeopleDocsReadMode,
} from '@/modules/people/domain/constants/person-document.constants';
import {
  InMemoryPersonDocumentRepository,
  peopleDocsSettingsOf,
} from '@/modules/people/testing/person-document-fakes.testing';

import { CreditedPersonResolver } from './credited-person.resolver';
import { PersonFollowService } from './person-follow.service';

const NOW = new Date('2026-12-09T15:30:00.000Z');
const USER_ID = 'user-1';

const syncedPerson: PersonRef = {
  personId: 'person-1',
  tmdbId: 10,
  knownForDepartment: 'Acting',
  baselineAt: new Date('2026-12-01T00:00:00.000Z'),
};

describe('PersonFollowService', () => {
  let follows: jest.Mocked<IPersonFollowRepository>;
  let library: jest.Mocked<IPersonLibraryRepository>;
  let syncQueue: { enqueueSync: jest.Mock };
  let service: PersonFollowService;
  let documents: InMemoryPersonDocumentRepository;
  let credits: { replaceWithBaseline: jest.Mock; resetBaseline: jest.Mock };
  let people: { findByTmdbId: jest.Mock; upsertStubs: jest.Mock };
  let titleCredits: { findCreditedIdentity: jest.Mock };

  beforeEach(() => {
    follows = {
      findPersonRef: jest.fn().mockResolvedValue(syncedPerson),
      isFollowed: jest.fn().mockResolvedValue(false),
      upsert: jest.fn().mockImplementation(async (userId, personId, notifyGroups) => ({
        userId,
        personId,
        notifyGroups,
        createdAt: NOW,
      })),
      remove: jest.fn().mockResolvedValue(undefined),
      findPage: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      findSettings: jest.fn().mockResolvedValue(null),
      findTmdbIds: jest.fn().mockResolvedValue([]),
    };
    library = {
      findCredits: jest.fn().mockResolvedValue([]),
      findSummaries: jest.fn().mockResolvedValue(new Map()),
      findUpcomingCandidates: jest.fn().mockResolvedValue([]),
    };
    syncQueue = { enqueueSync: jest.fn().mockResolvedValue(undefined) };
    documents = new InMemoryPersonDocumentRepository();
    credits = { replaceWithBaseline: jest.fn(), resetBaseline: jest.fn() };
    people = {
      findByTmdbId: jest.fn().mockResolvedValue(null),
      upsertStubs: jest.fn().mockResolvedValue(undefined),
    };
    titleCredits = { findCreditedIdentity: jest.fn().mockResolvedValue(null) };
    service = serviceIn(PEOPLE_DOCS_READ_MODE.OFF);
  });

  const serviceIn = (readMode: PeopleDocsReadMode) =>
    new PersonFollowService(
      follows,
      library,
      syncQueue,
      { now: () => NOW },
      documents,
      credits as never,
      peopleDocsSettingsOf({ readMode }),
      new CreditedPersonResolver(people, titleCredits),
    );

  describe('follow with documents read', () => {
    const SYNCED = new Date('2026-11-01T00:00:00.000Z');
    const credit = { titleTmdbId: 7, isBaseline: false } as never;

    beforeEach(() => {
      service = serviceIn(PEOPLE_DOCS_READ_MODE.ON);
      documents.documents.set(10, {
        tmdbId: 10,
        fetchedAt: SYNCED,
        document: { profile: {} as never, credits: [credit] },
      });
    });

    it('builds the baseline rows from the document for the first follower, without TMDB', async () => {
      await service.follow(USER_ID, 10, null);

      expect(credits.replaceWithBaseline.mock.invocationCallOrder[0]).toBeLessThan(
        follows.upsert.mock.invocationCallOrder[0],
      );
      expect(credits.replaceWithBaseline).toHaveBeenCalledWith('person-1', {
        credits: [credit],
        baselineAt: NOW,
        fetchedAt: SYNCED,
      });
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
    });

    it('replaces rows left from an earlier follow, so they never look like new work', async () => {
      follows.findPersonRef.mockResolvedValue({ ...syncedPerson, baselineAt: SYNCED });

      await service.follow(USER_ID, 10, null);

      expect(credits.replaceWithBaseline).toHaveBeenCalled();
    });

    it('leaves the baseline of a person someone else already follows', async () => {
      follows.isFollowed.mockResolvedValue(true);

      await service.follow(USER_ID, 10, null);

      expect(credits.replaceWithBaseline).not.toHaveBeenCalled();
      expect(follows.upsert).toHaveBeenCalled();
    });

    it('builds the baseline again when an earlier follow left none', async () => {
      follows.isFollowed.mockResolvedValue(true);
      follows.findPersonRef.mockResolvedValue({ ...syncedPerson, baselineAt: null });

      await service.follow(USER_ID, 10, null);

      expect(credits.replaceWithBaseline).toHaveBeenCalled();
    });

    it('keeps the follow and queues a sync when the baseline cannot be written', async () => {
      credits.replaceWithBaseline.mockRejectedValue(new Error('db down'));

      await expect(service.follow(USER_ID, 10, null)).resolves.toMatchObject({
        personId: 'person-1',
      });
      expect(credits.resetBaseline).toHaveBeenCalledWith('person-1');
      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(10, PERSON_SYNC_REASON.FOLLOWED);
    });

    it('resets an old baseline and queues the first sync when there is no document', async () => {
      documents.documents.clear();

      await service.follow(USER_ID, 10, null);

      expect(credits.resetBaseline).toHaveBeenCalledWith('person-1');
      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(10, PERSON_SYNC_REASON.FOLLOWED);
    });

    it('queues the first sync of a never viewed person', async () => {
      documents.documents.clear();
      follows.findPersonRef.mockResolvedValue({ ...syncedPerson, baselineAt: null });

      await service.follow(USER_ID, 10, null);

      expect(credits.resetBaseline).not.toHaveBeenCalled();
      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(10, PERSON_SYNC_REASON.FOLLOWED);
    });
  });

  describe('follow', () => {
    it('upserts the follow with the chosen roles', async () => {
      const follow = await service.follow(USER_ID, 10, [CREDIT_GROUP.DIRECTING]);

      expect(follows.upsert).toHaveBeenCalledWith('user-1', 'person-1', [CREDIT_GROUP.DIRECTING]);
      expect(follow.notifyGroups).toEqual([CREDIT_GROUP.DIRECTING]);
    });

    it('passes an omitted choice of roles on as omitted so an existing follow keeps its roles', async () => {
      await service.follow(USER_ID, 10);

      expect(follows.upsert).toHaveBeenCalledWith('user-1', 'person-1', undefined);
    });

    it('does not queue a sync for a person that already has a baseline', async () => {
      await service.follow(USER_ID, 10, null);

      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
    });

    it('queues a followed sync for a person that was never fully synced', async () => {
      follows.findPersonRef.mockResolvedValue({ ...syncedPerson, baselineAt: null });

      await service.follow(USER_ID, 10, null);

      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(10, PERSON_SYNC_REASON.FOLLOWED);
    });

    it('keeps the follow when queueing the sync fails', async () => {
      follows.findPersonRef.mockResolvedValue({ ...syncedPerson, baselineAt: null });
      syncQueue.enqueueSync.mockRejectedValue(new Error('redis down'));

      await expect(service.follow(USER_ID, 10, null)).resolves.toMatchObject({
        personId: 'person-1',
      });
    });

    it('creates the row of a credited person never opened before following and syncing them', async () => {
      const identity = { tmdbId: 99, name: 'Never Opened', profilePath: '/n.jpg' };
      const created = {
        personId: 'person-99',
        tmdbId: 99,
        knownForDepartment: null,
        baselineAt: null,
      };
      follows.findPersonRef.mockResolvedValueOnce(null).mockResolvedValueOnce(created);
      titleCredits.findCreditedIdentity.mockResolvedValue(identity);

      await expect(service.follow(USER_ID, 99, null)).resolves.toMatchObject({
        personId: 'person-99',
      });
      expect(people.upsertStubs).toHaveBeenCalledWith([identity]);
      expect(people.upsertStubs.mock.invocationCallOrder[0]).toBeLessThan(
        follows.upsert.mock.invocationCallOrder[0],
      );
      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(99, 'followed');
    });

    it('rejects a credited adult person whose row the stub upsert leaves adult', async () => {
      follows.findPersonRef.mockResolvedValue(null);
      titleCredits.findCreditedIdentity.mockResolvedValue({
        tmdbId: 98,
        name: 'Adult',
        profilePath: null,
      });

      await expect(service.follow(USER_ID, 98, null)).rejects.toBeInstanceOf(
        PersonNotFoundException,
      );
      expect(follows.upsert).not.toHaveBeenCalled();
    });

    it('rejects an unknown person without touching follows or the queue', async () => {
      follows.findPersonRef.mockResolvedValue(null);

      await expect(service.follow(USER_ID, 99, null)).rejects.toBeInstanceOf(
        PersonNotFoundException,
      );
      await expect(service.follow(USER_ID, 99, null)).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
      expect(follows.upsert).not.toHaveBeenCalled();
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
    });
  });

  describe('getFollow', () => {
    it('returns the settings of a followed person', async () => {
      const settings = { tmdbId: 10, notifyGroups: [CREDIT_GROUP.ACTING], followedAt: NOW };
      follows.findSettings.mockResolvedValue(settings);

      await expect(service.getFollow(USER_ID, 10)).resolves.toBe(settings);
      expect(follows.findSettings).toHaveBeenCalledWith('user-1', 10);
    });

    it('answers person not found when the user does not follow the person', async () => {
      await expect(service.getFollow(USER_ID, 10)).rejects.toMatchObject({
        code: ErrorCode.PERSON_NOT_FOUND,
      });
    });
  });

  describe('unfollow', () => {
    it('removes the follow by TMDB id', async () => {
      await service.unfollow(USER_ID, 10);

      expect(follows.remove).toHaveBeenCalledWith('user-1', 10);
    });
  });

  describe('listFollowed', () => {
    const record = {
      personId: 'person-1',
      tmdbId: 10,
      name: 'Ann',
      profilePath: null,
      knownForDepartment: 'Directing',
      notifyGroups: null,
      followedAt: NOW,
    };

    it('adds library totals and the next upcoming title to each person', async () => {
      follows.findPage.mockResolvedValue({ items: [record, { ...record, tmdbId: 11 }], total: 5 });
      library.findSummaries.mockResolvedValue(
        new Map([[10, { totals: { seen: 2, total: 9, inCatalog: 4 }, groups: [] }]]),
      );
      library.findUpcomingCandidates.mockResolvedValue([
        upcomingCandidate({ personTmdbId: 10, titleTmdbId: 7, releaseDate: '2027-03-01' }),
      ]);

      const page = await service.listFollowed(USER_ID, { limit: 2, offset: 0 });

      expect(page.total).toBe(5);
      expect(page.items[0].progress).toEqual({ seen: 2, total: 9, inCatalog: 4 });
      expect(page.items[0].nextUpcoming?.titleTmdbId).toBe(7);
      expect(page.items[1].progress).toEqual({ seen: 0, total: 0, inCatalog: 0 });
      expect(page.items[1].nextUpcoming).toBeNull();
      expect(library.findUpcomingCandidates).toHaveBeenCalledWith(USER_ID, '2026-12-09', [10, 11]);
    });

    it('adds the most seen group and its progress, and none for a person without credits', async () => {
      follows.findPage.mockResolvedValue({ items: [record, { ...record, tmdbId: 11 }], total: 2 });
      library.findSummaries.mockResolvedValue(
        new Map([
          [
            10,
            {
              totals: { seen: 12, total: 40, inCatalog: 16 },
              groups: [
                { group: CREDIT_GROUP.ACTING, seen: 9, total: 30, inCatalog: 12 },
                { group: CREDIT_GROUP.DIRECTING, seen: 7, total: 25, inCatalog: 10 },
              ],
            },
          ],
        ]),
      );

      const page = await service.listFollowed(USER_ID, { limit: 2, offset: 0 });

      expect(page.items[0].mainGroup).toBe(CREDIT_GROUP.ACTING);
      expect(page.items[0].mainGroupProgress).toEqual({ seen: 9, total: 30, inCatalog: 12 });
      expect(page.items[1].mainGroup).toBeNull();
      expect(page.items[1].mainGroupProgress).toBeNull();
    });

    it('falls back to the largest group when nothing is seen and the known-for group has no credits', async () => {
      follows.findPage.mockResolvedValue({
        items: [{ ...record, knownForDepartment: 'Writing' }],
        total: 1,
      });
      library.findSummaries.mockResolvedValue(
        new Map([
          [
            10,
            {
              totals: { seen: 0, total: 9, inCatalog: 3 },
              groups: [
                { group: CREDIT_GROUP.ACTING, seen: 0, total: 4, inCatalog: 2 },
                { group: CREDIT_GROUP.DIRECTING, seen: 0, total: 6, inCatalog: 1 },
              ],
            },
          ],
        ]),
      );

      const [person] = (await service.listFollowed(USER_ID, { limit: 1, offset: 0 })).items;

      expect(person.mainGroup).toBe(CREDIT_GROUP.DIRECTING);
    });

    it('reads the totals and the group totals of the whole page in one call', async () => {
      follows.findPage.mockResolvedValue({ items: [record, { ...record, tmdbId: 11 }], total: 2 });

      await service.listFollowed(USER_ID, { limit: 2, offset: 0 });

      expect(library.findSummaries).toHaveBeenCalledTimes(1);
      expect(library.findSummaries).toHaveBeenCalledWith(USER_ID, [10, 11], '2026-12-09');
    });
  });

  describe('listUpcoming', () => {
    it('pages merged upcoming titles of all followed people', async () => {
      library.findUpcomingCandidates.mockResolvedValue([
        upcomingCandidate({ titleTmdbId: 1, releaseDate: '2027-01-01' }),
        upcomingCandidate({ titleTmdbId: 2, releaseDate: '2027-02-01' }),
        upcomingCandidate({ titleTmdbId: 3, releaseDate: '2027-03-01' }),
      ]);

      const page = await service.listUpcoming(USER_ID, { limit: 2, offset: 1 });

      expect(library.findUpcomingCandidates).toHaveBeenCalledWith(USER_ID, '2026-12-09', null);
      expect(page.total).toBe(3);
      expect(page.items.map((title) => title.titleTmdbId)).toEqual([2, 3]);
    });
  });

  it('lists followed TMDB ids', async () => {
    follows.findTmdbIds.mockResolvedValue([3, 1]);

    await expect(service.listFollowedTmdbIds(USER_ID)).resolves.toEqual([3, 1]);
  });
});
