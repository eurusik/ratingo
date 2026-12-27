import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';

import { MediaType } from '../src/common/enums/media-type.enum';
import { AuthModule } from '../src/modules/auth/auth.module';
import { REFRESH_TOKENS_REPOSITORY } from '../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import { CLOCK_PORT } from '../src/modules/shared/clock';
import { type UpNextCandidate } from '../src/modules/user-media/domain/entities/up-next.entity';
import {
  type IUpNextReaderPort,
  UP_NEXT_READER_PORT,
} from '../src/modules/user-media/domain/ports/up-next-reader.port';
import { UserMediaModule } from '../src/modules/user-media/user-media.module';
import { USERS_REPOSITORY } from '../src/modules/users/domain/repositories/users.repository.interface';

import { createE2eApp, createE2eTestingModule } from './support/e2e-testing-module';
import { testUuid } from './support/test-uuid';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from './users/_fakes';

const NOW = new Date('2026-12-11T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

class InMemoryUpNextReader implements IUpNextReaderPort {
  readonly calls: Array<{ userId: string; now: Date }> = [];
  private readonly byUser = new Map<string, UpNextCandidate[]>();

  seed(userId: string, candidates: UpNextCandidate[]): void {
    this.byUser.set(userId, candidates);
  }

  async listCandidates(userId: string, now: Date): Promise<UpNextCandidate[]> {
    this.calls.push({ userId, now });
    return this.byUser.get(userId) ?? [];
  }
}

function titlesOf(res: request.Response): string[] {
  return res.body.data.data.map(
    (item: { mediaSummary: { title: string } }) => item.mediaSummary.title,
  );
}

function candidate(
  name: string,
  overrides: { airDate: Date | null; lastWatchedAt: Date | null; remainingAired?: number },
): UpNextCandidate {
  return {
    mediaSummary: {
      id: testUuid(`media-${name}`),
      type: MediaType.SHOW,
      title: name,
      slug: name,
      poster: null,
    },
    episode: {
      id: testUuid(`episode-${name}`),
      season: 1,
      episode: 2,
      airDate: overrides.airDate,
      airedFrom: overrides.airDate,
    },
    remainingAired: overrides.remainingAired ?? 3,
    nextAirDate: null,
    isSeasonFinale: false,
    lastWatchedAt: overrides.lastWatchedAt,
    rewatch: null,
  };
}

describe('Me up next e2e', () => {
  let app: INestApplication;
  let makeToken: (userId: string) => Promise<string>;
  const reader = new InMemoryUpNextReader();
  const upNext = (token: string, query = '') =>
    request(app.getHttpServer())
      .get(`/api/me/up-next${query}`)
      .set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const moduleFixture = await createE2eTestingModule({
      imports: [AuthModule, UserMediaModule],
    })
      .overrideProvider(USERS_REPOSITORY)
      .useValue(new InMemoryUsersRepository())
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useValue(new InMemoryRefreshTokensRepository())
      .overrideProvider(UP_NEXT_READER_PORT)
      .useValue(reader)
      .overrideProvider(CLOCK_PORT)
      .useValue({ now: () => NOW })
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
    await request(app.getHttpServer()).get('/api/me/up-next').expect(401);
  });

  it.each(['?limit=0', '?limit=21', '?limit=abc'])('rejects %s', async (query) => {
    const token = await makeToken(testUuid('user-bad-limit'));
    await upNext(token, query).expect(400);
  });

  it('lists aired next episodes in order with the total of all of them', async () => {
    const userId = testUuid('user-ordered');
    const sharedImportTime = daysAgo(40);
    reader.seed(userId, [
      candidate('stale', { airDate: daysAgo(60), lastWatchedAt: daysAgo(30) }),
      candidate('unaired', {
        airDate: new Date(NOW.getTime() + DAY_MS),
        lastWatchedAt: daysAgo(1),
      }),
      candidate('undated', { airDate: null, lastWatchedAt: daysAgo(1) }),
      candidate('imported-older', { airDate: daysAgo(90), lastWatchedAt: sharedImportTime }),
      candidate('imported-newer', { airDate: daysAgo(50), lastWatchedAt: sharedImportTime }),
      candidate('fresh', { airDate: daysAgo(2), lastWatchedAt: daysAgo(10), remainingAired: 1 }),
      candidate('fresher', { airDate: daysAgo(1), lastWatchedAt: daysAgo(10) }),
      candidate('recently-watched', { airDate: daysAgo(20), lastWatchedAt: daysAgo(3) }),
      candidate('never-watched', { airDate: daysAgo(100), lastWatchedAt: null }),
    ]);
    const token = await makeToken(userId);

    const res = await upNext(token).expect(200);

    expect(res.body.data.total).toBe(7);
    expect(titlesOf(res)).toEqual([
      'fresher',
      'fresh',
      'recently-watched',
      'stale',
      'imported-newer',
      'imported-older',
      'never-watched',
    ]);
    expect(res.body.data.data[1]).toMatchObject({
      isNew: true,
      remainingAired: 1,
      episode: { season: 1, episode: 2, airDate: daysAgo(2).toISOString() },
      lastWatchedAt: daysAgo(10).toISOString(),
      nextAirDate: null,
      isSeasonFinale: false,
    });
    expect(reader.calls.at(-1)).toEqual({ userId, now: NOW });
  });

  it('applies the limit without changing the total', async () => {
    const userId = testUuid('user-limited');
    reader.seed(userId, [
      candidate('a', { airDate: daysAgo(30), lastWatchedAt: daysAgo(3) }),
      candidate('b', { airDate: daysAgo(30), lastWatchedAt: daysAgo(4) }),
      candidate('c', { airDate: daysAgo(30), lastWatchedAt: daysAgo(5) }),
    ]);
    const token = await makeToken(userId);

    const res = await upNext(token, '?limit=2').expect(200);

    expect(res.body.data.total).toBe(3);
    expect(titlesOf(res)).toEqual(['a', 'b']);
  });

  it('returns an empty list for a user with nothing to watch', async () => {
    const token = await makeToken(testUuid('user-empty'));

    const res = await upNext(token).expect(200);

    expect(res.body.data).toEqual({ data: [], total: 0 });
  });
});
