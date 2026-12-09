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
import { PERSON_SYNC_QUEUE_PORT } from '../../src/modules/people/domain/ports/person-sync-queue.port';
import { PERSON_EVENT_FEED_REPOSITORY } from '../../src/modules/people/domain/repositories/person-event-feed.repository.interface';
import { PERSON_FOLLOW_REPOSITORY } from '../../src/modules/people/domain/repositories/person-follow.repository.interface';
import { PeopleModule } from '../../src/modules/people/people.module';
import { USERS_REPOSITORY } from '../../src/modules/users/domain/repositories/users.repository.interface';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from '../users/_fakes';

import { InMemoryPersonEventFeedRepository } from './_event-fakes';
import {
  InMemoryPeopleStore,
  InMemoryPersonFollowRepository,
  RecordingPersonSyncQueue,
  type SeedPerson,
} from './_follow-fakes';

const store = new InMemoryPeopleStore();
const syncQueue = new RecordingPersonSyncQueue();
const followRepository = new InMemoryPersonFollowRepository(store);
const feedRepository = new InMemoryPersonEventFeedRepository(store);

@Global()
@Module({
  providers: [{ provide: PERSON_SYNC_QUEUE_PORT, useValue: syncQueue }],
  exports: [PERSON_SYNC_QUEUE_PORT],
})
class FakePersonSyncQueueModule {}

const FOLLOWED_AT = new Date('2026-12-01T00:00:00.000Z');
const day = (date: string) => new Date(`${date}T08:00:00.000Z`);

const person = (tmdbId: number, name: string, extra: Partial<SeedPerson> = {}): SeedPerson => ({
  personId: `person-${tmdbId}`,
  tmdbId,
  name,
  profilePath: `/${tmdbId}.jpg`,
  knownForDepartment: 'Acting',
  baselineAt: FOLLOWED_AT,
  ...extra,
});

const ann = person(100, 'Ann Actor');
const bob = person(200, 'Bob Director');
const adult = person(300, 'Adult Person', { isAdult: true });

describe('Me people events e2e', () => {
  let app: INestApplication;
  let makeToken: (userId: string) => Promise<string>;

  const http = () => request(app.getHttpServer());
  const feed = (token: string, query = '') =>
    http().get(`/api/me/people/events${query}`).set('Authorization', `Bearer ${token}`);

  const follow = async (
    userId: string,
    seed: SeedPerson,
    extra: { at?: Date; groups?: CreditGroup[] } = {},
  ) => {
    const row = await followRepository.upsert(userId, seed.personId, extra.groups ?? null);
    row.createdAt = extra.at ?? FOLLOWED_AT;
  };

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
      .useValue(followRepository)
      .overrideProvider(PERSON_EVENT_FEED_REPOSITORY)
      .useValue(feedRepository)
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
    feedRepository.events.length = 0;
    store.addPerson(ann);
    store.addPerson(bob);
    store.addPerson(adult);
  });

  it('rejects a guest with 401', async () => {
    await http().get('/api/me/people/events').expect(401);
  });

  it('groups the people of one title, newest title first, and is never cached', async () => {
    const token = await makeToken('user-1');
    await follow('user-1', ann);
    await follow('user-1', bob);
    store.addCatalogTitle(MediaType.MOVIE, 10, { slug: 'big-film' });
    feedRepository.events.push(
      {
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 10,
        creditGroups: [CREDIT_GROUP.ACTING],
        character: 'Hero',
        title: 'Big Film',
        releaseDate: '2027-03-01',
        titleStatus: 'Post Production',
        occurredAt: day('2026-12-05'),
      },
      {
        personTmdbId: 200,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 10,
        creditGroups: [CREDIT_GROUP.DIRECTING],
        jobs: ['Director'],
        title: 'Big Film',
        occurredAt: day('2026-12-06'),
      },
      {
        personTmdbId: 100,
        mediaType: MediaType.SHOW,
        titleTmdbId: 10,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: 'Small Show',
        occurredAt: day('2026-12-04'),
      },
    );

    const res = await feed(token).expect(200);

    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body.data.meta).toEqual({
      count: 2,
      total: 2,
      limit: 20,
      offset: 0,
      hasMore: false,
    });
    expect(res.body.data.data).toEqual([
      {
        kind: 'announced',
        occurredAt: '2026-12-06T08:00:00.000Z',
        mediaType: 'movie',
        titleTmdbId: 10,
        title: 'Big Film',
        poster: null,
        releaseDate: '2027-03-01',
        titleStatus: 'Post Production',
        media: { id: 'media-movie-10', slug: 'big-film' },
        people: [
          expect.objectContaining({
            tmdbId: 100,
            name: 'Ann Actor',
            slug: 'ann-actor',
            groups: ['acting'],
            jobs: [],
            character: 'Hero',
          }),
          expect.objectContaining({ tmdbId: 200, groups: ['directing'], jobs: ['Director'] }),
        ],
      },
      expect.objectContaining({ mediaType: 'show', titleTmdbId: 10, media: null }),
    ]);
    expect(res.body.data.data[0].people[0].profile).not.toBeNull();
  });

  it('shows only events after since and after the follow', async () => {
    const token = await makeToken('user-1');
    await follow('user-1', ann, { at: new Date('2026-12-03T00:00:00.000Z') });
    feedRepository.events.push(
      ...['2026-12-02', '2026-12-04', '2026-12-08'].map((date, index) => ({
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId: index + 1,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: `Film ${index + 1}`,
        occurredAt: day(date),
      })),
    );

    const all = await feed(token).expect(200);
    const recent = await feed(token, '?since=2026-12-05T00:00:00.000Z').expect(200);

    expect(all.body.data.data.map((item: { titleTmdbId: number }) => item.titleTmdbId)).toEqual([
      3, 2,
    ]);
    expect(recent.body.data.data.map((item: { titleTmdbId: number }) => item.titleTmdbId)).toEqual([
      3,
    ]);
  });

  it('respects the roles the user follows a person for', async () => {
    const token = await makeToken('user-1');
    await follow('user-1', ann, { groups: [CREDIT_GROUP.DIRECTING] });
    feedRepository.events.push(
      {
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 1,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: 'Acting Job',
        occurredAt: day('2026-12-05'),
      },
      {
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 2,
        creditGroups: [CREDIT_GROUP.DIRECTING],
        title: 'Directing Job',
        occurredAt: day('2026-12-05'),
      },
    );

    const res = await feed(token).expect(200);

    expect(res.body.data.data.map((item: { title: string }) => item.title)).toEqual([
      'Directing Job',
    ]);
  });

  it('excludes adult people, ineligible titles and people the user does not follow', async () => {
    const token = await makeToken('user-1');
    await follow('user-1', adult);
    await follow('user-1', ann);
    await follow('user-2', bob);
    feedRepository.events.push(
      {
        personTmdbId: 300,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 1,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: 'Adult Film',
        occurredAt: day('2026-12-05'),
      },
      {
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 2,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: 'Ineligible',
        occurredAt: day('2026-12-05'),
        ineligible: true,
      },
      {
        personTmdbId: 200,
        mediaType: MediaType.MOVIE,
        titleTmdbId: 3,
        creditGroups: [CREDIT_GROUP.DIRECTING],
        title: 'Not Followed',
        occurredAt: day('2026-12-05'),
      },
    );

    const res = await feed(token).expect(200);

    expect(res.body.data).toEqual({
      data: [],
      meta: { count: 0, total: 0, limit: 20, offset: 0, hasMore: false },
    });
  });

  it('pages by limit and reports more titles', async () => {
    const token = await makeToken('user-1');
    await follow('user-1', ann);
    feedRepository.events.push(
      ...[1, 2, 3].map((titleTmdbId) => ({
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: `Film ${titleTmdbId}`,
        occurredAt: day(`2026-12-0${titleTmdbId + 2}`),
      })),
    );

    const res = await feed(token, '?limit=2').expect(200);

    expect(res.body.data.data).toHaveLength(2);
    expect(res.body.data.meta).toEqual({ count: 2, total: 3, limit: 2, offset: 0, hasMore: true });
  });

  it('pages by offset without gaps and reports the last page', async () => {
    const token = await makeToken('user-1');
    await follow('user-1', ann);
    feedRepository.events.push(
      ...[1, 2, 3].map((titleTmdbId) => ({
        personTmdbId: 100,
        mediaType: MediaType.MOVIE,
        titleTmdbId,
        creditGroups: [CREDIT_GROUP.ACTING],
        title: `Film ${titleTmdbId}`,
        occurredAt: day(`2026-12-0${titleTmdbId + 2}`),
      })),
    );

    const first = await feed(token, '?limit=2&offset=0').expect(200);
    const second = await feed(token, '?limit=2&offset=2').expect(200);
    const past = await feed(token, '?limit=2&offset=10').expect(200);

    const ids = (res: request.Response) =>
      res.body.data.data.map((item: { titleTmdbId: number }) => item.titleTmdbId);
    expect([...ids(first), ...ids(second)]).toEqual([3, 2, 1]);
    expect(second.body.data.meta).toEqual({
      count: 1,
      total: 3,
      limit: 2,
      offset: 2,
      hasMore: false,
    });
    expect(past.body.data.data).toEqual([]);
    expect(past.body.data.meta.hasMore).toBe(false);
  });

  it.each([
    '?limit=0',
    '?limit=51',
    '?limit=abc',
    '?offset=-1',
    '?offset=2001',
    '?offset=abc',
    '?since=yesterday',
    '?unknown=1',
  ])('rejects %s with 400', async (query) => {
    const token = await makeToken('user-1');

    await feed(token, query).expect(400);
  });
});
