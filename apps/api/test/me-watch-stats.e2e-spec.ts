import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';

import { MediaType } from '../src/common/enums/media-type.enum';
import { AuthModule } from '../src/modules/auth/auth.module';
import { REFRESH_TOKENS_REPOSITORY } from '../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import { CLOCK_PORT } from '../src/modules/shared/clock';
import { type WatchHistory } from '../src/modules/user-media/domain/entities/watch-stats.entity';
import { markOf } from '../src/modules/user-media/domain/policies/watch-stats.testing';
import {
  type IWatchStatsReaderPort,
  WATCH_STATS_READER_PORT,
} from '../src/modules/user-media/domain/ports/watch-stats-reader.port';
import { type UserMediaSummary } from '../src/modules/user-media/domain/repositories/user-media-state.repository.interface';
import { UserMediaModule } from '../src/modules/user-media/user-media.module';
import { USERS_REPOSITORY } from '../src/modules/users/domain/repositories/users.repository.interface';

import { createE2eApp, createE2eTestingModule } from './support/e2e-testing-module';
import { testUuid } from './support/test-uuid';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from './users/_fakes';

const NOW = new Date('2026-12-12T12:00:00.000Z');
const PATH = '/api/me/watch-stats';
const SHOW_ID = testUuid('watched-show');
const MOVIE_ID = testUuid('watched-movie');

const EMPTY_HISTORY: WatchHistory = { marks: [], rewatches: [] };

class InMemoryWatchStatsReader implements IWatchStatsReaderPort {
  private readonly byUser = new Map<string, WatchHistory>();

  seed(userId: string, history: WatchHistory): void {
    this.byUser.set(userId, history);
  }

  async readHistory(userId: string): Promise<WatchHistory> {
    return this.byUser.get(userId) ?? EMPTY_HISTORY;
  }

  async findTitles(ids: readonly string[]): Promise<Map<string, UserMediaSummary>> {
    return new Map(
      ids.map((id) => [
        id,
        {
          id,
          type: id === MOVIE_ID ? MediaType.MOVIE : MediaType.SHOW,
          title: id === MOVIE_ID ? 'Movie' : 'Show',
          slug: id,
          poster: null,
        },
      ]),
    );
  }
}

describe('Me watch stats e2e', () => {
  let app: INestApplication;
  let makeToken: (userId: string) => Promise<string>;
  const reader = new InMemoryWatchStatsReader();
  const clock = { now: () => NOW };
  const stats = async (userId: string, query: string): Promise<request.Test> => {
    const token = await makeToken(userId);
    return request(app.getHttpServer())
      .get(`${PATH}${query}`)
      .set('Authorization', `Bearer ${token}`);
  };

  beforeAll(async () => {
    const moduleFixture = await createE2eTestingModule({
      imports: [AuthModule, UserMediaModule],
    })
      .overrideProvider(USERS_REPOSITORY)
      .useValue(new InMemoryUsersRepository())
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useValue(new InMemoryRefreshTokensRepository())
      .overrideProvider(WATCH_STATS_READER_PORT)
      .useValue(reader)
      .overrideProvider(CLOCK_PORT)
      .useValue(clock)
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

  it('rejects a guest', async () => {
    await request(app.getHttpServer()).get(`${PATH}?period=month`).expect(401);
  });

  it.each([
    '',
    '?period=week',
    '?period=month&at=2026-13',
    '?period=month&at=2026',
    '?period=month&at=',
    '?period=year&at=2026-12',
    '?period=all&at=2026',
    '?period=month&at=2026-12&at=2026-11',
    '?period=month&tz=Mars/Base',
    '?period=month&tz=%2B02:00',
    '?period=month&tz=',
  ])('rejects "%s"', async (query) => {
    const res = await stats(testUuid('user-bad-query'), query);
    expect(res.status).toBe(400);
  });

  it('answers a newcomer', async () => {
    const res = await stats(testUuid('user-newcomer'), '?period=month');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      isEmptyHistory: true,
      period: { mode: 'month', key: '2026-12', isCurrent: true, latestWatchedKey: null },
      totals: { minutes: 0, movies: { count: 0 }, episodes: { count: 0 } },
      comparison: null,
      titles: [],
      mostRewatched: [],
    });
  });

  it('gives the month with its days, titles and the comparison', async () => {
    const userId = testUuid('user-december');
    reader.seed(userId, {
      marks: [
        markOf({ mediaItemId: SHOW_ID, day: '2026-12-10', count: 2, minutes: 100 }),
        markOf({ mediaItemId: SHOW_ID, day: '2026-12-11', count: 10, minutes: 500 }),
        markOf({ mediaItemId: MOVIE_ID, type: MediaType.MOVIE, day: '2026-11-05', minutes: 120 }),
      ],
      rewatches: [],
    });

    const { body } = await stats(userId, '?period=month&at=2026-12');

    expect(body.data).toMatchObject({
      totals: { minutes: 600, episodes: { count: 12, minutes: 600, repeats: 0 }, untimed: 0 },
      comparison: { key: '2026-11', basis: 'same_days', minutes: 120 },
      offChartMinutes: 500,
      titles: [{ media: { id: SHOW_ID, title: 'Show' }, minutes: 600, count: 12, atOnceCount: 10 }],
    });
    expect(body.data.buckets).toHaveLength(31);
    expect(body.data.buckets[9]).toEqual({
      key: '2026-12-10',
      movies: 0,
      episodes: 2,
      minutes: 100,
      titles: [{ mediaItemId: SHOW_ID, minutes: 100, count: 2, isRepeat: false }],
    });
  });

  it('opens the month that has begun where the viewer is', async () => {
    const newYearInKyiv = jest
      .spyOn(clock, 'now')
      .mockReturnValue(new Date('2026-12-31T22:30:00Z'));
    const userId = testUuid('user-abroad');

    const atHome = await stats(userId, '?period=month');
    const abroad = await stats(userId, '?period=month&tz=Europe/London');
    newYearInKyiv.mockRestore();

    expect(atHome.body.data.period.key).toBe('2027-01');
    expect(abroad.body.data.period.key).toBe('2026-12');
  });

  it('gives the year with what is watched again', async () => {
    const userId = testUuid('user-year');
    reader.seed(userId, {
      marks: [markOf({ mediaItemId: MOVIE_ID, type: MediaType.MOVIE, isRepeat: true })],
      rewatches: [{ mediaItemId: MOVIE_ID, day: '2026-12-10', isDateKnown: true }],
    });

    const { body } = await stats(userId, '?period=year');

    expect(body.data.period.key).toBe('2026');
    expect(body.data.buckets).toHaveLength(12);
    expect(body.data.mostRewatched).toEqual([
      { media: expect.objectContaining({ id: MOVIE_ID, title: 'Movie' }), times: 1 },
    ]);
  });
});
