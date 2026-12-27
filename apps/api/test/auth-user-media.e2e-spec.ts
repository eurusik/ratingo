import { INestApplication } from '@nestjs/common';
import { TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthModule } from '../src/modules/auth/auth.module';
import { UsersModule } from '../src/modules/users/users.module';
import { UserMediaModule } from '../src/modules/user-media/user-media.module';
import { USERS_REPOSITORY } from '../src/modules/users/domain/repositories/users.repository.interface';
import { REFRESH_TOKENS_REPOSITORY } from '../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import {
  IUserMediaStateRepository,
  USER_MEDIA_STATE_REPOSITORY,
  UpsertUserMediaStateData,
} from '../src/modules/user-media/domain/repositories/user-media-state.repository.interface';
import { UserMediaState } from '../src/modules/user-media/domain/entities/user-media-state.entity';
import { MEDIA_LOOKUP_PORT } from '../src/modules/user-media/domain/constants/import.constants';
import { EPISODE_PROGRESS_REPOSITORY } from '../src/modules/user-media/domain/repositories/episode-progress.repository.interface';
import { MediaType } from '../src/common/enums/media-type.enum';
import { createE2eApp, createE2eTestingModule } from './support/e2e-testing-module';
import { testUuid } from './support/test-uuid';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from './users/_fakes';

type MediaSummary = {
  id: string;
  type: MediaType;
  title: string;
  slug: string;
  poster: null;
};

type MediaStateWithSummary = UserMediaState & { mediaSummary: MediaSummary };

class InMemoryUserMediaRepository implements IUserMediaStateRepository {
  private states: MediaStateWithSummary[] = [];

  private makeSummary(mediaItemId: string): MediaSummary {
    return {
      id: mediaItemId,
      type: 'movie',
      title: `Title ${mediaItemId}`,
      slug: `slug-${mediaItemId}`,
      poster: null,
    } as MediaSummary;
  }

  async upsert(data: UpsertUserMediaStateData): Promise<UserMediaState> {
    const existing = this.states.find(
      (s) => s.userId === data.userId && s.mediaItemId === data.mediaItemId,
    );
    if (existing) {
      existing.state = data.state;
      existing.rating = data.rating ?? null;
      existing.progress = data.progress ?? null;
      existing.notes = data.notes ?? null;
      if (data.stateImplied !== undefined) existing.stateImplied = data.stateImplied;
      existing.updatedAt = new Date();
      return existing;
    }
    const created: MediaStateWithSummary = {
      id: `state-${this.states.length + 1}`,
      userId: data.userId,
      mediaItemId: data.mediaItemId,
      state: data.state,
      rating: data.rating ?? null,
      progress: data.progress ?? null,
      notes: data.notes ?? null,
      stateImplied: data.stateImplied ?? false,
      createdAt: new Date(),
      updatedAt: new Date(),
      mediaSummary: this.makeSummary(data.mediaItemId),
    };
    this.states.push(created);
    return created;
  }

  async updateStateIfIn(
    userId: string,
    mediaItemId: string,
    fromStates: ReadonlyArray<UserMediaState['state']>,
    toState: UserMediaState['state'],
  ): Promise<{ previous: UserMediaState['state']; current: UserMediaState } | null> {
    const row = this.states.find((s) => s.userId === userId && s.mediaItemId === mediaItemId);
    if (!row || !fromStates.includes(row.state)) return null;
    const previous = row.state;
    row.state = toState;
    row.stateImplied = false;
    row.updatedAt = new Date();
    return { previous, current: row };
  }

  async findOne(userId: string, mediaItemId: string): Promise<UserMediaState | null> {
    return this.states.find((s) => s.userId === userId && s.mediaItemId === mediaItemId) ?? null;
  }

  async listByUser(userId: string, limit = 20, offset = 0): Promise<UserMediaState[]> {
    return this.states.filter((s) => s.userId === userId).slice(offset, offset + limit);
  }

  async findManyByMediaIds(userId: string, mediaItemIds: string[]): Promise<UserMediaState[]> {
    return this.states.filter((s) => s.userId === userId && mediaItemIds.includes(s.mediaItemId));
  }

  async listWithMedia(userId: string, limit = 20, offset = 0, options?: any) {
    let items = this.states.filter((s) => s.userId === userId);

    if (options?.ratedOnly) {
      items = items.filter((s) => s.rating !== null);
    }

    if (options?.states?.length) {
      items = items.filter((s) => options.states.includes(s.state));
    }

    return items.slice(offset, offset + limit);
  }

  async countWithMedia(userId: string, options?: any): Promise<number> {
    let items = this.states.filter((s) => s.userId === userId);

    if (options?.ratedOnly) {
      items = items.filter((s) => s.rating !== null);
    }

    if (options?.states?.length) {
      items = items.filter((s) => options.states.includes(s.state));
    }

    return items.length;
  }

  async listActivityWithMedia(userId: string, limit = 20, offset = 0): Promise<any[]> {
    let items = this.states.filter((s) => s.userId === userId);
    items = items.filter((s) => s.state === 'watching' || s.progress !== null);
    items = [...items].sort((a, b) => (b.updatedAt as any) - (a.updatedAt as any));
    return items.slice(offset, offset + limit);
  }

  async listContinueWithMedia(userId: string, limit = 20, offset = 0): Promise<any[]> {
    let items = this.states.filter((s) => s.userId === userId);
    items = items.filter((s) => s.progress !== null);
    items = [...items].sort((a, b) => (b.updatedAt as any) - (a.updatedAt as any));
    return items.slice(offset, offset + limit);
  }

  async countActivityWithMedia(userId: string): Promise<number> {
    return this.states.filter(
      (s) => s.userId === userId && (s.state === 'watching' || s.progress !== null),
    ).length;
  }

  async countContinueWithMedia(userId: string): Promise<number> {
    return this.states.filter((s) => s.userId === userId && s.progress !== null).length;
  }

  async getStats(userId: string) {
    const byUser = this.states.filter((s) => s.userId === userId);
    const rated = byUser.filter((s) => s.rating !== null);
    return {
      moviesRated: rated.filter((s) => s.mediaSummary.type === MediaType.MOVIE).length,
      showsRated: rated.filter((s) => s.mediaSummary.type === MediaType.SHOW).length,
      watchlistCount: byUser.filter((s) => s.state === 'planned').length,
    };
  }

  async findOneWithMedia(userId: string, mediaItemId: string) {
    return this.states.find((s) => s.userId === userId && s.mediaItemId === mediaItemId) ?? null;
  }

  async delete(userId: string, mediaItemId: string): Promise<void> {
    const index = this.states.findIndex(
      (s) => s.userId === userId && s.mediaItemId === mediaItemId,
    );
    if (index !== -1) {
      this.states.splice(index, 1);
    }
  }

  async listFavoriteUpdates(_userId: string, _options: any): Promise<any[]> {
    return [];
  }
  async findByMediaAndState(
    mediaItemId: string,
    state: string,
  ): Promise<Array<{ userId: string }>> {
    return this.states
      .filter((s: any) => s.mediaItemId === mediaItemId && s.state === state)
      .map((s: any) => ({ userId: s.userId }));
  }
  async bulkImport(
    _userId: string,
    _items: Array<{ mediaItemId: string; state: string; rating: number | null }>,
    _overwrite: boolean,
  ): Promise<{ imported: number; skipped: number; plannedMediaItemIds: string[] }> {
    return { imported: 0, skipped: 0, plannedMediaItemIds: [] };
  }

  async upsertWithGuard(data: any, guard: (existing: any) => void): Promise<any> {
    const existing = this.states.find(
      (s: any) => s.userId === data.userId && s.mediaItemId === data.mediaItemId,
    );
    guard(existing ?? null);
    return this.upsert(data);
  }

  async bulkReturnToWatchingOnNewEpisode(
    mediaItemId: string,
    finishedState: string,
  ): Promise<any[]> {
    const transitioned: any[] = [];
    for (const s of this.states) {
      if ((s as any).mediaItemId === mediaItemId && (s as any).state === finishedState) {
        (s as any).state = 'watching';
        (s as any).updatedAt = new Date();
        transitioned.push(s);
      }
    }
    return transitioned;
  }
}

class InMemoryEpisodeProgressRepository {
  private readonly watched = new Map<string, number>();

  async countWatchedForMedia(userId: string, mediaItemId: string): Promise<number> {
    return this.watched.get(`${userId}:${mediaItemId}`) ?? 0;
  }

  async deleteAllForMedia(userId: string, mediaItemId: string): Promise<void> {
    this.watched.delete(`${userId}:${mediaItemId}`);
  }
}

const movieLookup = {
  findTypeById: async () => MediaType.MOVIE,
};

describe('User Media e2e', () => {
  let app: INestApplication;
  const baseUrl = '/api/auth';
  const mediaUrl = '/api/user-media';
  const registerAndLogin = async (suffix = '') => {
    const ts = Date.now().toString().slice(-8);
    const sfx = suffix.slice(0, 6);
    const email = `m${sfx}${ts}@example.com`;
    const username = `m${sfx}${ts}`;
    const password = 'S3curePassw0rd';
    const reg = await request(app.getHttpServer())
      .post(`${baseUrl}/register`)
      .send({ email, username, password })
      .expect(201);
    return reg.body.data.accessToken as string;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await createE2eTestingModule({
      imports: [AuthModule, UsersModule, UserMediaModule],
    })
      .overrideProvider(USERS_REPOSITORY)
      .useClass(InMemoryUsersRepository)
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useClass(InMemoryRefreshTokensRepository)
      .overrideProvider(USER_MEDIA_STATE_REPOSITORY)
      .useClass(InMemoryUserMediaRepository)
      .overrideProvider(EPISODE_PROGRESS_REPOSITORY)
      .useClass(InMemoryEpisodeProgressRepository)
      .overrideProvider(MEDIA_LOOKUP_PORT)
      .useValue(movieLookup)
      .compile();

    app = await createE2eApp(moduleFixture);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated requests', async () => {
    const mediaItemId = testUuid('mid-unauth');
    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .send({ state: 'watching' })
      .expect(401);
    await request(app.getHttpServer()).get(`${mediaUrl}/${mediaItemId}`).expect(401);
    await request(app.getHttpServer()).get(`${mediaUrl}`).expect(401);
    await request(app.getHttpServer()).delete(`${mediaUrl}/${mediaItemId}`).expect(401);
  });

  it('removes a title from the library and is idempotent', async () => {
    const token = await registerAndLogin('remove');
    const mediaItemId = testUuid('mid-remove');

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'completed', rating: 80 })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    const after = await request(app.getHttpServer())
      .get(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(after.body.data ?? null).toBeNull();

    await request(app.getHttpServer())
      .delete(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
  });

  it('rejects removing with a non-uuid id', async () => {
    const token = await registerAndLogin('rmbad');
    await request(app.getHttpServer())
      .delete(`${mediaUrl}/not-a-uuid`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  it('clearing the rating of a rating-only entry removes it from the library', async () => {
    const token = await registerAndLogin('rateonly');
    const mediaItemId = testUuid('mid-rate-only');

    const rated = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 80 })
      .expect(200);
    expect(rated.body.data.state).toBe('completed');
    expect(rated.body.data.stateImplied).toBe(true);

    const cleared = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: null })
      .expect(200);
    expect(cleared.body.data ?? null).toBeNull();
  });

  it('clearing the rating keeps a state the user chose', async () => {
    const token = await registerAndLogin('ratekeep');
    const mediaItemId = testUuid('mid-rate-keep');

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'completed' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 80 })
      .expect(200);

    const cleared = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: null })
      .expect(200);
    expect(cleared.body.data.state).toBe('completed');
    expect(cleared.body.data.rating).toBeNull();
    expect(cleared.body.data.stateImplied).toBe(false);
  });

  it('set/get/list with bearer', async () => {
    const token = await registerAndLogin();

    const mediaItemId = testUuid('mid-1');

    const setRes = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'watching', rating: 8 })
      .expect(200);
    expect(setRes.body.success).toBe(true);
    expect(setRes.body.data.state).toBe('watching');
    expect(setRes.body.data.mediaSummary.card).toBeDefined();
    expect(setRes.body.data.mediaSummary.card.badgeKey).toBeNull();
    expect(setRes.body.data.mediaSummary.card.primaryCta).toBe('OPEN');
    expect(setRes.body.data.mediaSummary.card.continue).toBeNull();

    const getRes = await request(app.getHttpServer())
      .get(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(getRes.body.success).toBe(true);
    expect(getRes.body.data.mediaSummary.id).toBe(mediaItemId);
    expect(getRes.body.data.mediaSummary.card).toBeDefined();
    expect(getRes.body.data.mediaSummary.card.primaryCta).toBe('OPEN');

    const listRes = await request(app.getHttpServer())
      .get(`${mediaUrl}?limit=10&offset=0`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(listRes.body.success).toBe(true);
    expect(Array.isArray(listRes.body.data)).toBe(true);
    expect(listRes.body.data.length).toBeGreaterThan(0);
    expect(listRes.body.data[0].mediaSummary.card).toBeDefined();
  });

  it('upsert updates existing state and supports nullable fields', async () => {
    const token = await registerAndLogin('upsert');
    const mediaItemId = testUuid('mid-upsert');

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'watching', rating: 7, notes: 'first' })
      .expect(200);

    const second = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'completed', rating: null, progress: null, notes: null })
      .expect(200);

    expect(second.body.data.state).toBe('completed');
    expect(second.body.data.rating).toBeNull();
    expect(second.body.data.notes).toBeNull();
  });

  it('returns CONTINUE badge when progress.seasons exists', async () => {
    const token = await registerAndLogin('continue');
    const mediaItemId = testUuid('mid-continue');

    const res = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'watching', progress: { seasons: { 1: 3 } } })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.mediaSummary.card).toBeDefined();
    expect(res.body.data.mediaSummary.card.badgeKey).toBe('CONTINUE');
    expect(res.body.data.mediaSummary.card.primaryCta).toBe('CONTINUE');
    expect(res.body.data.mediaSummary.card.continue).toEqual({ season: 1, episode: 3 });
  });

  it('auto-upgrades state to watching when progress is provided', async () => {
    const token = await registerAndLogin('progress-up');
    const mediaItemId = testUuid('mid-progress-upgrade');

    const res = await request(app.getHttpServer())
      .patch(`${mediaUrl}/${mediaItemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'planned', progress: { seasons: { 1: 2 } } })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.state).toBe('watching');
    expect(res.body.data.progress).toEqual({ seasons: { 1: 2 } });
  });

  it('rejects progress for completed/dropped states', async () => {
    const token = await registerAndLogin('progress-reject');

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${testUuid('mid-progress-completed')}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'completed', progress: { seasons: { 1: 2 } } })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${testUuid('mid-progress-dropped')}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'dropped', progress: { seasons: { 1: 2 } } })
      .expect(400);
  });

  it('pagination respects limit/offset', async () => {
    const token = await registerAndLogin('page');

    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .patch(`${mediaUrl}/${testUuid(`mid-page-${i}`)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ state: 'watching' })
        .expect(200);
    }

    const page1 = await request(app.getHttpServer())
      .get(`${mediaUrl}?limit=2&offset=0`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const page2 = await request(app.getHttpServer())
      .get(`${mediaUrl}?limit=2&offset=2`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(page1.body.data.length).toBe(2);
    expect(page2.body.data.length).toBe(2);
    expect(page1.body.data[0].mediaItemId).not.toBe(page2.body.data[0].mediaItemId);
  });

  it('lists continue items (progress only) and sets listContext=CONTINUE_LIST', async () => {
    const token = await registerAndLogin('continue-list');

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${testUuid('mid-continue-a')}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'watching', progress: { seasons: { 1: 1 } } })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`${mediaUrl}/${testUuid('mid-continue-b')}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ state: 'watching' })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get(`${mediaUrl}/continue?limit=10&offset=0`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].progress).toEqual({ seasons: { 1: 1 } });
    expect(res.body.data[0].mediaSummary.card).toBeDefined();
    expect(res.body.data[0].mediaSummary.card.listContext).toBe('CONTINUE_LIST');
    expect(res.body.data[0].mediaSummary.card.badgeKey).toBe('CONTINUE');
    expect(res.body.data[0].mediaSummary.card.primaryCta).toBe('CONTINUE');
  });
});
