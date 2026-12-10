import { Global, Module } from '@nestjs/common';
import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';

import { MediaType } from '../../src/common/enums/media-type.enum';
import { AuthModule } from '../../src/modules/auth/auth.module';
import { REFRESH_TOKENS_REPOSITORY } from '../../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import { type KnownTitleMatch } from '../../src/modules/people/domain/entities/known-people';
import { PERSON_SYNC_QUEUE_PORT } from '../../src/modules/people/domain/ports/person-sync-queue.port';
import {
  KNOWN_PEOPLE_REPOSITORY,
  type IKnownPeopleRepository,
} from '../../src/modules/people/domain/repositories/known-people.repository.interface';
import { PeopleModule } from '../../src/modules/people/people.module';
import { USERS_REPOSITORY } from '../../src/modules/users/domain/repositories/users.repository.interface';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from '../users/_fakes';

import { RecordingPersonSyncQueue } from './_follow-fakes';

const TITLE_ID = '0b9c7e7e-8f43-4b0c-9a51-2f0f4b1f1a01';
const UNKNOWN_TITLE_ID = '6d1a4f0e-2c55-4c8e-a1f4-3b6f3d7c9e02';

class InMemoryKnownPeopleRepository implements IKnownPeopleRepository {
  readonly readyTitles = new Set<string>();
  readonly matchesByUser = new Map<string, KnownTitleMatch[]>();

  isReadyTitle(mediaItemId: string): Promise<boolean> {
    return Promise.resolve(this.readyTitles.has(mediaItemId));
  }

  findMatches(userId: string): Promise<KnownTitleMatch[]> {
    return Promise.resolve(this.matchesByUser.get(userId) ?? []);
  }
}

const repository = new InMemoryKnownPeopleRepository();
const syncQueue = new RecordingPersonSyncQueue();

@Global()
@Module({
  providers: [{ provide: PERSON_SYNC_QUEUE_PORT, useValue: syncQueue }],
  exports: [PERSON_SYNC_QUEUE_PORT],
})
class FakePersonSyncQueueModule {}

function match(overrides: Partial<KnownTitleMatch>): KnownTitleMatch {
  return {
    personTmdbId: 1190668,
    inCast: true,
    inCrew: false,
    mediaItemId: 'little-women',
    type: MediaType.MOVIE,
    slug: 'malenki-zhinky',
    title: 'Маленькі жінки',
    posterPath: '/little-women.jpg',
    activityAt: new Date('2026-11-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('Me known people e2e', () => {
  let app: INestApplication;
  let makeToken: (userId: string) => Promise<string>;

  const http = () => request(app.getHttpServer());
  const path = (mediaItemId: string) => `/api/me/titles/${mediaItemId}/known-people`;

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
      .overrideProvider(KNOWN_PEOPLE_REPOSITORY)
      .useValue(repository)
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
    repository.readyTitles.clear();
    repository.matchesByUser.clear();
    repository.readyTitles.add(TITLE_ID);
  });

  it('rejects a guest', async () => {
    await http().get(path(TITLE_ID)).expect(401);
  });

  it('rejects an id that is not a UUID', async () => {
    const token = await makeToken('user-1');

    await http().get(path('dune')).set('Authorization', `Bearer ${token}`).expect(400);
  });

  it('answers 404 for a title that is unknown, deleted or not ready', async () => {
    const token = await makeToken('user-1');

    const res = await http()
      .get(path(UNKNOWN_TITLE_ID))
      .set('Authorization', `Bearer ${token}`)
      .expect(404);

    expect(res.body.error.code).toBe('MEDIA_NOT_FOUND');
  });

  it('returns no people when nothing in the library matches, never cached', async () => {
    const token = await makeToken('user-1');

    const res = await http()
      .get(path(TITLE_ID))
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body.data).toEqual({ people: [] });
  });

  it('returns each known person with up to two library titles, most recent first', async () => {
    const token = await makeToken('user-1');
    repository.matchesByUser.set('user-1', [
      match({ mediaItemId: 'dune', slug: 'dyuna', title: 'Дюна', posterPath: '/dune.jpg' }),
      match({
        mediaItemId: 'wonka',
        slug: 'vonka',
        title: 'Вонка',
        posterPath: '/wonka.jpg',
        activityAt: new Date('2026-12-01T00:00:00.000Z'),
      }),
      match({ mediaItemId: 'old', activityAt: new Date('2024-01-01T00:00:00.000Z') }),
      match({ personTmdbId: 7, inCast: false, inCrew: true, posterPath: null }),
    ]);

    const res = await http()
      .get(path(TITLE_ID))
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.data).toEqual({
      people: [
        {
          tmdbId: 1190668,
          inCast: true,
          inCrew: false,
          titles: [
            { type: 'movie', slug: 'vonka', title: 'Вонка', posterPath: '/wonka.jpg' },
            { type: 'movie', slug: 'dyuna', title: 'Дюна', posterPath: '/dune.jpg' },
          ],
        },
      ],
    });
  });

  it('answers only for the signed-in viewer', async () => {
    repository.matchesByUser.set('user-1', [match({})]);
    const token = await makeToken('user-2');

    const res = await http()
      .get(path(TITLE_ID))
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.data.people).toEqual([]);
  });
});
