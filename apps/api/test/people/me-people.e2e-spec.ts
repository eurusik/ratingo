import { Global, Module } from '@nestjs/common';
import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';

import { MediaType } from '../../src/common/enums/media-type.enum';
import { AuthModule } from '../../src/modules/auth/auth.module';
import { REFRESH_TOKENS_REPOSITORY } from '../../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import {
  CREDIT_GROUP,
  type CreditGroup,
} from '../../src/modules/people/domain/constants/credit-group';
import { LIBRARY_STATE } from '../../src/modules/people/domain/constants/person-library.constants';
import { PERSON_SYNC_QUEUE_PORT } from '../../src/modules/people/domain/ports/person-sync-queue.port';
import { PERSON_DOCUMENT_REPOSITORY } from '../../src/modules/people/domain/repositories/person-document.repository.interface';
import { PERSON_REPOSITORY } from '../../src/modules/people/domain/repositories/person.repository.interface';
import { TITLE_CREDITS_REPOSITORY } from '../../src/modules/people/domain/repositories/title-credits.repository.interface';
import { InMemoryPersonDocumentRepository } from '../../src/modules/people/testing/person-document-fakes.testing';
import { PERSON_FOLLOW_REPOSITORY } from '../../src/modules/people/domain/repositories/person-follow.repository.interface';
import { PERSON_LIBRARY_REPOSITORY } from '../../src/modules/people/domain/repositories/person-library.repository.interface';
import { CLOCK_PORT } from '../../src/modules/shared/clock';
import { PeopleModule } from '../../src/modules/people/people.module';
import { USERS_REPOSITORY } from '../../src/modules/users/domain/repositories/users.repository.interface';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from '../users/_fakes';

import {
  InMemoryPeopleStore,
  InMemoryPersonFollowRepository,
  InMemoryPersonLibraryRepository,
  RecordingPersonSyncQueue,
  type SeedPerson,
} from './_follow-fakes';

const store = new InMemoryPeopleStore();
const syncQueue = new RecordingPersonSyncQueue();

@Global()
@Module({
  providers: [{ provide: PERSON_SYNC_QUEUE_PORT, useValue: syncQueue }],
  exports: [PERSON_SYNC_QUEUE_PORT],
})
class FakePersonSyncQueueModule {}

const SYNCED_AT = new Date('2026-11-01T00:00:00.000Z');

const ann: SeedPerson = {
  personId: 'person-ann',
  tmdbId: 100,
  name: 'Ann Actor',
  profilePath: '/ann.jpg',
  knownForDepartment: 'Acting',
  baselineAt: SYNCED_AT,
};
const bob: SeedPerson = {
  personId: 'person-bob',
  tmdbId: 200,
  name: 'Bob Director',
  profilePath: null,
  knownForDepartment: 'Directing',
  baselineAt: SYNCED_AT,
};
const fresh: SeedPerson = {
  personId: 'person-fresh',
  tmdbId: 300,
  name: 'Fresh Stub',
  profilePath: null,
  knownForDepartment: null,
  baselineAt: null,
};

const NOW = new Date('2026-12-09T12:00:00.000Z');

describe('Me people e2e', () => {
  let app: INestApplication;
  let makeToken: (userId: string) => Promise<string>;

  const http = () => request(app.getHttpServer());
  const authed = (method: 'get' | 'put' | 'delete', path: string, token: string) =>
    http()[method](`/api/me/people${path}`).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const moduleFixture = await createE2eTestingModule({
      imports: [FakePersonSyncQueueModule, AuthModule, PeopleModule],
    })
      .overrideProvider(PERSON_SYNC_QUEUE_PORT)
      .useValue(syncQueue)
      .overrideProvider(USERS_REPOSITORY)
      .useValue(new InMemoryUsersRepository())
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useValue(new InMemoryRefreshTokensRepository())
      .overrideProvider(PERSON_FOLLOW_REPOSITORY)
      .useValue(new InMemoryPersonFollowRepository(store))
      .overrideProvider(PERSON_DOCUMENT_REPOSITORY)
      .useValue(new InMemoryPersonDocumentRepository())
      .overrideProvider(PERSON_LIBRARY_REPOSITORY)
      .useValue(new InMemoryPersonLibraryRepository(store))
      .overrideProvider(CLOCK_PORT)
      .useValue({ now: () => NOW })
      .overrideProvider(TITLE_CREDITS_REPOSITORY)
      .useValue({ findCreditedIdentity: () => Promise.resolve(null) })
      .overrideProvider(PERSON_REPOSITORY)
      .useValue({
        findByTmdbId: (tmdbId: number) => Promise.resolve(store.people.get(tmdbId) ?? null),
        upsertStubs: () => Promise.resolve(),
      })
      .compile();
    app = await createE2eApp(moduleFixture);
    const config = app.get(ConfigService);
    const jwt = app.get(JwtService);
    makeToken = (userId) =>
      jwt.signAsync(
        { sub: userId, email: `${userId}@example.com`, role: 'user' },
        { secret: config.get<string>('auth.accessTokenSecret'), expiresIn: '15m' },
      );
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    store.clear();
    syncQueue.calls.length = 0;
    store.addPerson(ann);
    store.addPerson(bob);
    store.addPerson(fresh);
  });

  describe('guards', () => {
    it.each([
      ['get', ''],
      ['get', '/ids'],
      ['get', '/upcoming'],
      ['get', '/100/progress'],
      ['get', '/100/follow'],
      ['put', '/100/follow'],
      ['delete', '/100/follow'],
    ] as const)('rejects a guest on %s %s', async (method, path) => {
      await http()[method](`/api/me/people${path}`).expect(401);
    });
  });

  describe('follow and unfollow', () => {
    it('follows with all roles by default and is idempotent', async () => {
      const token = await makeToken('user-1');

      const first = await authed('put', '/100/follow', token).send({}).expect(200);
      const second = await authed('put', '/100/follow', token).send({}).expect(200);

      expect(first.body.data).toEqual({ isFollowing: true, notifyGroups: null });
      expect(second.body.data).toEqual({ isFollowing: true, notifyGroups: null });
      const ids = await authed('get', '/ids', token).expect(200);
      expect(ids.body.data).toEqual({ tmdbIds: [100] });
    });

    it('accepts a missing body', async () => {
      const token = await makeToken('user-1');

      const res = await authed('put', '/100/follow', token).expect(200);

      expect(res.body.data.notifyGroups).toBeNull();
    });

    it('keeps the roles of an existing follow on a repeated PUT without a body or without notifyGroups', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token)
        .send({ notifyGroups: ['directing'] })
        .expect(200);

      const noBody = await authed('put', '/100/follow', token).expect(200);
      const emptyBody = await authed('put', '/100/follow', token).send({}).expect(200);

      expect(noBody.body.data.notifyGroups).toEqual(['directing']);
      expect(emptyBody.body.data.notifyGroups).toEqual(['directing']);
      const list = await authed('get', '', token).expect(200);
      expect(list.body.data.data[0].notifyGroups).toEqual(['directing']);
      expect(list.body.data.meta.total).toBe(1);
    });

    it('changes the toggled roles on a repeated follow without duplicating it', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);

      const toggled = await authed('put', '/100/follow', token)
        .send({ notifyGroups: ['directing', 'writing'] })
        .expect(200);
      const reset = await authed('put', '/100/follow', token)
        .send({ notifyGroups: null })
        .expect(200);

      expect(toggled.body.data.notifyGroups).toEqual(['directing', 'writing']);
      expect(reset.body.data.notifyGroups).toBeNull();
      const list = await authed('get', '', token).expect(200);
      expect(list.body.data.meta.total).toBe(1);
    });

    it.each([
      { notifyGroups: ['producer'] },
      { notifyGroups: [] },
      { notifyGroups: ['acting', 'acting'] },
      { notifyGroups: ['acting', 'directing', 'writing', 'creator', 'acting'] },
      { notifyGroups: 'acting' },
      { somethingElse: 1 },
    ])('rejects the body %j with 400', async (body) => {
      const token = await makeToken('user-1');

      await authed('put', '/100/follow', token).send(body).expect(400);
    });

    it('rejects a malformed or out-of-range id with 400', async () => {
      const token = await makeToken('user-1');

      await authed('put', '/abc/follow', token).send({}).expect(400);
      await authed('put', '/0/follow', token).send({}).expect(400);
      await authed('put', '/2147483648/follow', token).send({}).expect(400);
    });

    it('answers 404 for an unknown person and stores nothing', async () => {
      const token = await makeToken('user-1');

      await authed('put', '/999/follow', token).send({}).expect(404);

      const ids = await authed('get', '/ids', token).expect(200);
      expect(ids.body.data.tmdbIds).toEqual([]);
      expect(syncQueue.calls).toEqual([]);
    });

    it('queues a followed sync only for a person that was never fully synced', async () => {
      const token = await makeToken('user-1');

      await authed('put', '/100/follow', token).send({}).expect(200);
      expect(syncQueue.calls).toEqual([]);

      await authed('put', '/300/follow', token).send({}).expect(200);
      expect(syncQueue.calls).toEqual([{ tmdbId: 300, reason: 'followed' }]);
    });

    it('unfollows idempotently, also an unknown or never followed person', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);

      const first = await authed('delete', '/100/follow', token).expect(200);
      const second = await authed('delete', '/100/follow', token).expect(200);
      const unknown = await authed('delete', '/999/follow', token).expect(200);

      expect(first.body.data).toEqual({ isFollowing: false });
      expect(second.body.data).toEqual({ isFollowing: false });
      expect(unknown.body.data).toEqual({ isFollowing: false });
      const ids = await authed('get', '/ids', token).expect(200);
      expect(ids.body.data.tmdbIds).toEqual([]);
    });

    it('keeps follows per user', async () => {
      const tokenA = await makeToken('user-a');
      const tokenB = await makeToken('user-b');
      await authed('put', '/100/follow', tokenA).send({}).expect(200);

      const ids = await authed('get', '/ids', tokenB).expect(200);

      expect(ids.body.data.tmdbIds).toEqual([]);
    });
  });

  describe('follow settings', () => {
    it('returns the roles and the follow date of a followed person', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token)
        .send({ notifyGroups: ['directing', 'writing'] })
        .expect(200);

      const res = await authed('get', '/100/follow', token).expect(200);

      expect(res.body.data).toEqual({
        tmdbId: 100,
        followedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/),
        notifyGroups: ['directing', 'writing'],
      });
      expect(res.headers['cache-control']).toBe('private, no-store');
    });

    it('returns null roles for a follow with all roles and follows the toggles', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);

      const all = await authed('get', '/100/follow', token).expect(200);
      await authed('put', '/100/follow', token)
        .send({ notifyGroups: ['acting'] })
        .expect(200);
      const acting = await authed('get', '/100/follow', token).expect(200);

      expect(all.body.data.notifyGroups).toBeNull();
      expect(acting.body.data.notifyGroups).toEqual(['acting']);
      expect(acting.body.data.followedAt).toBe(all.body.data.followedAt);
    });

    it('answers 404 PERSON_NOT_FOUND when the user does not follow the person', async () => {
      const token = await makeToken('user-1');
      const other = await makeToken('user-2');
      await authed('put', '/100/follow', other).send({}).expect(200);

      const notFollowed = await authed('get', '/100/follow', token).expect(404);
      const unknown = await authed('get', '/999/follow', token).expect(404);

      expect(notFollowed.body.error.code).toBe('PERSON_NOT_FOUND');
      expect(unknown.body.error.code).toBe('PERSON_NOT_FOUND');
    });

    it('answers 404 after the user unfollows', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);
      await authed('delete', '/100/follow', token).expect(200);

      await authed('get', '/100/follow', token).expect(404);
    });

    it('rejects a malformed id with 400', async () => {
      const token = await makeToken('user-1');

      await authed('get', '/abc/follow', token).expect(400);
    });
  });

  describe('adult people', () => {
    const adult: SeedPerson = {
      personId: 'person-adult',
      tmdbId: 400,
      name: 'Adult Person',
      profilePath: null,
      knownForDepartment: 'Acting',
      baselineAt: SYNCED_AT,
      isAdult: true,
    };
    const adultCredit = {
      mediaType: MediaType.MOVIE,
      titleTmdbId: 77,
      creditGroups: [CREDIT_GROUP.ACTING],
      title: 'Adult title',
      releaseDate: '2999-01-01',
    };

    it('answers 404 PERSON_NOT_FOUND for follow and progress and queues nothing', async () => {
      store.addPerson({ ...adult, baselineAt: null }, [adultCredit]);
      const token = await makeToken('user-1');

      const follow = await authed('put', '/400/follow', token).send({}).expect(404);
      const progress = await authed('get', '/400/progress', token).expect(404);

      expect(follow.body.error.code).toBe('PERSON_NOT_FOUND');
      expect(progress.body.error.code).toBe('PERSON_NOT_FOUND');
      expect(syncQueue.calls).toEqual([]);
    });

    it('hides a person flagged adult after being followed from list, ids and upcoming', async () => {
      store.addPerson({ ...adult, isAdult: false }, [adultCredit]);
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);
      await authed('put', '/400/follow', token).send({}).expect(200);
      store.people.set(400, adult);

      const list = await authed('get', '', token).expect(200);
      const ids = await authed('get', '/ids', token).expect(200);
      const upcoming = await authed('get', '/upcoming', token).expect(200);

      expect(list.body.data.data.map((p: { tmdbId: number }) => p.tmdbId)).toEqual([100]);
      expect(list.body.data.meta.total).toBe(1);
      expect(ids.body.data.tmdbIds).toEqual([100]);
      expect(upcoming.body.data.data).toEqual([]);
    });

    it('answers 404 for the follow settings of a person flagged adult after being followed', async () => {
      store.addPerson({ ...adult, isAdult: false }, [adultCredit]);
      const token = await makeToken('user-1');
      await authed('put', '/400/follow', token).send({}).expect(200);
      store.people.set(400, adult);

      const res = await authed('get', '/400/follow', token).expect(404);

      expect(res.body.error.code).toBe('PERSON_NOT_FOUND');
    });

    it('still lets the user unfollow such a person', async () => {
      store.addPerson(adult);
      const token = await makeToken('user-1');

      await authed('delete', '/400/follow', token).expect(200);
    });
  });

  describe('list', () => {
    it('lists followed people newest first with pagination meta', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);
      await authed('put', '/200/follow', token)
        .send({ notifyGroups: ['directing'] })
        .expect(200);

      const page = await authed('get', '?limit=1&offset=0', token).expect(200);
      const rest = await authed('get', '?limit=1&offset=1', token).expect(200);

      expect(page.body.data.data.map((p: { tmdbId: number }) => p.tmdbId)).toEqual([200]);
      expect(page.body.data.meta).toMatchObject({ total: 2, count: 1, hasMore: true });
      expect(page.body.data.data[0]).toMatchObject({
        name: 'Bob Director',
        slug: 'bob-director',
        profile: null,
        notifyGroups: ['directing'],
        nextUpcoming: null,
        progress: { seen: 0, total: 0, inCatalog: 0 },
        mainGroup: null,
        mainGroupProgress: null,
      });
      expect(rest.body.data.data[0].profile.small).toContain('/ann.jpg');
      expect(rest.body.data.meta.hasMore).toBe(false);
    });

    it('returns an empty page for a user who follows nobody', async () => {
      const token = await makeToken('user-1');

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data).toEqual([]);
      expect(res.body.data.meta).toMatchObject({ total: 0, count: 0, hasMore: false });
    });

    it('rejects an out-of-range limit', async () => {
      const token = await makeToken('user-1');

      await authed('get', '?limit=1000', token).expect(400);
    });

    it('shows seen/total over released titles only, and the next upcoming title', async () => {
      const token = await makeToken('user-1');
      store.addPerson(ann, [
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 1,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Seen Movie',
          releaseDate: '2020-01-01',
        },
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 2,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Coming',
          releaseDate: '2999-01-01',
        },
      ]);
      store.addCatalogTitle(MediaType.MOVIE, 1);
      store.setState('user-1', MediaType.MOVIE, 1, LIBRARY_STATE.COMPLETED);
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data[0].progress).toEqual({ seen: 1, total: 1, inCatalog: 1 });
      expect(res.body.data.data[0].nextUpcoming).toMatchObject({
        tmdbId: 2,
        title: 'Coming',
        releaseDate: '2999-01-01',
        media: null,
      });
    });

    it('leaves a guest episode out of the main role progress', async () => {
      const token = await makeToken('user-1');
      store.addPerson(ann, [
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 1,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Lead Movie',
          releaseDate: '2020-01-01',
        },
        {
          mediaType: MediaType.SHOW,
          titleTmdbId: 3,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Long Show',
          releaseDate: '1989-12-17',
          episodeCount: 1,
        },
      ]);
      store.addCatalogTitle(MediaType.MOVIE, 1);
      store.addCatalogTitle(MediaType.SHOW, 3);
      store.setState('user-1', MediaType.SHOW, 3, LIBRARY_STATE.COMPLETED);
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data[0].mainGroupProgress).toEqual({ seen: 0, total: 1, inCatalog: 1 });
    });

    it('links the next upcoming title to the catalog with its id and slug', async () => {
      const token = await makeToken('user-1');
      store.addPerson(ann, [
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 2,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Coming',
          releaseDate: '2999-01-01',
        },
      ]);
      store.addCatalogTitle(MediaType.MOVIE, 2);
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data[0].nextUpcoming.media).toEqual({
        id: 'media-movie-2',
        slug: 'catalog-2',
      });
      expect(res.body.data.data[0].nextUpcoming).not.toHaveProperty('slug');
    });
  });

  describe('list main group', () => {
    const credit = (titleTmdbId: number, group: CreditGroup, releaseDate = '2020-01-01') => ({
      mediaType: MediaType.MOVIE,
      titleTmdbId,
      creditGroups: [group],
      title: `Title ${titleTmdbId}`,
      releaseDate,
    });

    it('shows the progress of the most seen group next to the all-credits progress', async () => {
      const token = await makeToken('user-1');
      store.addPerson(bob, [
        credit(1, CREDIT_GROUP.DIRECTING),
        credit(2, CREDIT_GROUP.DIRECTING),
        credit(3, CREDIT_GROUP.DIRECTING),
        credit(4, CREDIT_GROUP.ACTING),
        credit(5, CREDIT_GROUP.ACTING),
        credit(6, CREDIT_GROUP.ACTING),
        credit(7, CREDIT_GROUP.ACTING),
      ]);
      [1, 2, 4, 5].forEach((id) => store.addCatalogTitle(MediaType.MOVIE, id));
      store.setState('user-1', MediaType.MOVIE, 1, LIBRARY_STATE.COMPLETED);
      store.setState('user-1', MediaType.MOVIE, 4, LIBRARY_STATE.COMPLETED);
      store.setState('user-1', MediaType.MOVIE, 5, LIBRARY_STATE.COMPLETED);
      await authed('put', '/200/follow', token).send({}).expect(200);

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data[0]).toMatchObject({
        mainGroup: 'acting',
        mainGroupProgress: { seen: 2, total: 4, inCatalog: 2 },
        progress: { seen: 3, total: 7, inCatalog: 4 },
      });
    });

    it('falls back to the largest group when the known-for group has no credits', async () => {
      const token = await makeToken('user-1');
      store.addPerson({ ...ann, knownForDepartment: 'Writing' }, [
        credit(1, CREDIT_GROUP.ACTING),
        credit(2, CREDIT_GROUP.ACTING),
        credit(3, CREDIT_GROUP.DIRECTING),
      ]);
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data[0].mainGroup).toBe('acting');
      expect(res.body.data.data[0].mainGroupProgress).toEqual({ seen: 0, total: 2, inCatalog: 0 });
    });

    it('has no main group for a person without credits', async () => {
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '', token).expect(200);

      expect(res.body.data.data[0].mainGroup).toBeNull();
      expect(res.body.data.data[0].mainGroupProgress).toBeNull();
    });

    it('matches the group progress of the person progress endpoint', async () => {
      const token = await makeToken('user-1');
      store.addPerson(bob, [
        credit(1, CREDIT_GROUP.DIRECTING),
        credit(2, CREDIT_GROUP.DIRECTING),
        credit(3, CREDIT_GROUP.ACTING),
      ]);
      [1, 3].forEach((id) => store.addCatalogTitle(MediaType.MOVIE, id));
      store.setState('user-1', MediaType.MOVIE, 1, LIBRARY_STATE.COMPLETED);
      await authed('put', '/200/follow', token).send({}).expect(200);

      const list = await authed('get', '', token).expect(200);
      const progress = await authed('get', '/200/progress', token).expect(200);

      const { mainGroup, mainGroupProgress } = list.body.data.data[0];
      expect(progress.body.data.mainGroup).toBe(mainGroup);
      const group = progress.body.data.groups.find(
        (candidate: { group: string }) => candidate.group === mainGroup,
      );
      expect(mainGroupProgress).toEqual({
        seen: group.seen,
        total: group.total,
        inCatalog: group.inCatalog,
      });
    });
  });

  describe('progress', () => {
    const seedLibrary = () => {
      store.addPerson(ann, [
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 1,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Completed movie',
          releaseDate: '2010-01-01',
        },
        {
          mediaType: MediaType.SHOW,
          titleTmdbId: 2,
          creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.CREATOR],
          title: 'Caught up show',
          releaseDate: '2015-01-01',
        },
        {
          mediaType: MediaType.SHOW,
          titleTmdbId: 3,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Watching show',
          releaseDate: '2018-01-01',
        },
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 4,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Unseen movie',
          releaseDate: '2019-01-01',
          knownForRank: 1,
        },
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 5,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Not in our catalog',
          releaseDate: '2021-01-01',
        },
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 6,
          creditGroups: [CREDIT_GROUP.DIRECTING],
          title: 'Directed, not seen',
          releaseDate: '2022-01-01',
        },
      ]);
      [
        [MediaType.MOVIE, 1],
        [MediaType.SHOW, 2],
        [MediaType.SHOW, 3],
        [MediaType.MOVIE, 4],
        [MediaType.MOVIE, 6],
      ].forEach(([type, id]) => store.addCatalogTitle(type as MediaType, id as number));
      store.setState('user-1', MediaType.MOVIE, 1, LIBRARY_STATE.COMPLETED);
      store.setState('user-1', MediaType.SHOW, 2, LIBRARY_STATE.CAUGHT_UP);
      store.setState('user-1', MediaType.SHOW, 3, LIBRARY_STATE.WATCHING);
      store.setState('user-1', MediaType.MOVIE, 5, LIBRARY_STATE.COMPLETED);
    };

    it('counts seen, in progress, total and in-catalog per role', async () => {
      seedLibrary();
      const token = await makeToken('user-1');

      const res = await authed('get', '/100/progress', token).expect(200);

      expect(res.body.data.groups).toEqual([
        { group: 'acting', seen: 2, inProgress: 1, total: 5, inCatalog: 4 },
        { group: 'directing', seen: 0, inProgress: 0, total: 1, inCatalog: 1 },
        { group: 'creator', seen: 1, inProgress: 0, total: 1, inCatalog: 1 },
      ]);
      expect(
        res.body.data.groups.every(
          (g: { seen: number; inCatalog: number; total: number }) =>
            g.seen <= g.inCatalog && g.inCatalog <= g.total,
        ),
      ).toBe(true);
    });

    it('suggests the best-ranked unseen released title of the main role', async () => {
      seedLibrary();
      const token = await makeToken('user-1');

      const res = await authed('get', '/100/progress', token).expect(200);

      expect(res.body.data.mainGroup).toBe('acting');
      expect(res.body.data.nextToWatch).toMatchObject({
        mediaType: 'movie',
        tmdbId: 4,
        title: 'Catalog 4',
        slug: 'catalog-4',
        releaseDate: '2020-01-01',
      });
    });

    it('skips a catalog title that the active policy marks ineligible and keeps it in inCatalog', async () => {
      seedLibrary();
      store.addCatalogTitle(MediaType.MOVIE, 4, {}, { isEligible: false });
      const token = await makeToken('user-1');

      const res = await authed('get', '/100/progress', token).expect(200);

      expect(res.body.data.nextToWatch).toMatchObject({ tmdbId: 3, mediaType: 'show' });
      expect(res.body.data.groups[0]).toMatchObject({ group: 'acting', inCatalog: 4 });
    });

    it('has no next title when every unseen candidate is ineligible', async () => {
      seedLibrary();
      store.addCatalogTitle(MediaType.MOVIE, 4, {}, { isEligible: false });
      store.addCatalogTitle(MediaType.SHOW, 3, {}, { isEligible: false });
      const token = await makeToken('user-1');

      const res = await authed('get', '/100/progress', token).expect(200);

      expect(res.body.data.nextToWatch).toBeNull();
    });

    it("does not count another user's library", async () => {
      seedLibrary();
      const token = await makeToken('user-2');

      const res = await authed('get', '/100/progress', token).expect(200);

      expect(res.body.data.groups[0]).toEqual({
        group: 'acting',
        seen: 0,
        inProgress: 0,
        total: 5,
        inCatalog: 4,
      });
    });

    it('works without following and returns null next for a person without credits', async () => {
      const token = await makeToken('user-1');

      const res = await authed('get', '/200/progress', token).expect(200);

      expect(res.body.data).toEqual({ groups: [], mainGroup: null, nextToWatch: null });
    });

    it('answers 404 for an unknown person', async () => {
      const token = await makeToken('user-1');

      await authed('get', '/999/progress', token).expect(404);
    });
  });

  describe('upcoming', () => {
    const seedUpcoming = () => {
      store.addPerson(ann, [
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 10,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Acting later',
          releaseDate: '2999-06-01',
        },
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 11,
          creditGroups: [CREDIT_GROUP.DIRECTING],
          title: 'Directing sooner',
          releaseDate: '2999-02-01',
        },
        {
          mediaType: MediaType.SHOW,
          titleTmdbId: 12,
          creditGroups: [CREDIT_GROUP.CREATOR],
          title: 'Undated show',
          releaseDate: null,
        },
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 13,
          creditGroups: [CREDIT_GROUP.ACTING],
          title: 'Already out',
          releaseDate: '2001-01-01',
        },
      ]);
      store.addPerson(bob, [
        {
          mediaType: MediaType.MOVIE,
          titleTmdbId: 10,
          creditGroups: [CREDIT_GROUP.DIRECTING],
          title: 'Acting later',
          releaseDate: '2999-06-01',
        },
      ]);
      store.addCatalogTitle(MediaType.MOVIE, 10);
    };

    it('lists dated titles first, then undated, merging followed people of one title', async () => {
      seedUpcoming();
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);
      await authed('put', '/200/follow', token).send({}).expect(200);

      const res = await authed('get', '/upcoming', token).expect(200);

      const titles = res.body.data.data;
      expect(titles.map((t: { tmdbId: number }) => t.tmdbId)).toEqual([11, 10, 12]);
      expect(titles[1].people.map((p: { name: string }) => p.name)).toEqual([
        'Ann Actor',
        'Bob Director',
      ]);
      expect(titles[1]).toMatchObject({
        media: { id: 'media-movie-10', slug: 'catalog-10' },
        releaseDate: '2999-06-01',
      });
      expect(titles[2]).toMatchObject({ releaseDate: null, mediaType: 'show' });
      expect(res.body.data.meta).toMatchObject({ total: 3, count: 3, hasMore: false });
    });

    it('links a catalog title with its id and slug and leaves the others without media', async () => {
      seedUpcoming();
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '/upcoming', token).expect(200);

      const byId = Object.fromEntries(
        res.body.data.data.map((title: { tmdbId: number }) => [title.tmdbId, title]),
      );
      expect(byId[10].media).toEqual({ id: 'media-movie-10', slug: 'catalog-10' });
      expect(byId[11].media).toBeNull();
      expect(byId[12].media).toBeNull();
    });

    it('respects the roles chosen per follow', async () => {
      seedUpcoming();
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token)
        .send({ notifyGroups: ['directing'] })
        .expect(200);

      const res = await authed('get', '/upcoming', token).expect(200);

      expect(res.body.data.data.map((t: { tmdbId: number }) => t.tmdbId)).toEqual([11]);
    });

    it('changes the result when the roles are toggled back to all', async () => {
      seedUpcoming();
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token)
        .send({ notifyGroups: ['creator'] })
        .expect(200);
      const narrow = await authed('get', '/upcoming', token).expect(200);
      await authed('put', '/100/follow', token).send({ notifyGroups: null }).expect(200);
      const all = await authed('get', '/upcoming', token).expect(200);

      expect(narrow.body.data.data.map((t: { tmdbId: number }) => t.tmdbId)).toEqual([12]);
      expect(all.body.data.data).toHaveLength(3);
    });

    it('pages the result', async () => {
      seedUpcoming();
      const token = await makeToken('user-1');
      await authed('put', '/100/follow', token).send({}).expect(200);

      const res = await authed('get', '/upcoming?limit=1&offset=1', token).expect(200);

      expect(res.body.data.data.map((t: { tmdbId: number }) => t.tmdbId)).toEqual([10]);
      expect(res.body.data.meta).toMatchObject({ total: 3, count: 1, hasMore: true });
    });

    describe('one rule with the person page', () => {
      const credit = (
        titleTmdbId: number,
        title: string,
        releaseDate: string | null,
        isBaseline: boolean,
      ) => ({
        mediaType: MediaType.MOVIE,
        titleTmdbId,
        creditGroups: [CREDIT_GROUP.ACTING],
        title,
        releaseDate,
        isBaseline,
      });

      const seedRuleCredits = () => {
        store.addPerson(ann, [
          credit(30, 'Releases today', '2026-12-09', false),
          credit(31, 'Releases tomorrow', '2026-12-10', false),
          credit(32, 'Undated baseline', null, true),
          credit(33, 'Undated new', null, false),
          credit(34, 'Undated baseline pre-release', null, true),
          credit(35, 'Undated baseline released', null, true),
        ]);
        store.addCatalogTitle(MediaType.MOVIE, 34, {}, { status: 'In Production' });
        store.addCatalogTitle(MediaType.MOVIE, 35, {}, { status: 'Released' });
      };

      it('lists a title releasing today as released, an undated baseline credit as not upcoming and a pre-release one as upcoming', async () => {
        seedRuleCredits();
        const token = await makeToken('user-1');
        await authed('put', '/100/follow', token).send({}).expect(200);

        const res = await authed('get', '/upcoming', token).expect(200);

        expect(res.body.data.data.map((t: { title: string }) => t.title)).toEqual([
          'Releases tomorrow',
          'Undated new',
          'Undated baseline pre-release',
        ]);
      });

      it('takes the next upcoming title of the list from the same rule', async () => {
        store.addPerson(ann, [
          credit(30, 'Releases today', '2026-12-09', false),
          credit(32, 'Undated baseline', null, true),
          credit(34, 'Undated baseline pre-release', null, true),
        ]);
        store.addCatalogTitle(MediaType.MOVIE, 34, {}, { status: 'In Production' });
        const token = await makeToken('user-1');
        await authed('put', '/100/follow', token).send({}).expect(200);

        const res = await authed('get', '', token).expect(200);

        expect(res.body.data.data[0].nextUpcoming).toMatchObject({
          tmdbId: 34,
          releaseDate: null,
        });
      });
    });

    it('is empty for a user who follows nobody', async () => {
      seedUpcoming();
      const token = await makeToken('user-1');

      const res = await authed('get', '/upcoming', token).expect(200);

      expect(res.body.data.data).toEqual([]);
    });
  });

  it('marks responses as not cacheable', async () => {
    const token = await makeToken('user-1');

    const res = await authed('get', '/ids', token).expect(200);

    expect(res.headers['cache-control']).toBe('private, no-store');
  });
});
