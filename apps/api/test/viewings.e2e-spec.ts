import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import * as request from 'supertest';

import { MediaType } from '../src/common/enums/media-type.enum';
import { SavedItemsService } from '../src/modules/user-actions/public';
import {
  VIEWING_CHANGE,
  VIEWING_REPOSITORY,
} from '../src/modules/user-media/domain/repositories/viewing.repository.interface';

import { testUuid } from './support/test-uuid';
import { createUsersApp, type UsersE2eContext } from './users/_harness';

const MOVIE_ID = testUuid('rewatched-movie');
const VIEWING_ID = testUuid('viewing');
const PATH = `/api/user-media/${MOVIE_ID}/viewings`;
const WATCHED_AT = new Date('2025-02-14T10:00:00.000Z');
const VIEWING = { id: VIEWING_ID, number: 1, watchedAt: WATCHED_AT, dateKnown: true };

describe('Viewings e2e', () => {
  let ctx: UsersE2eContext;
  let token: string;
  let server: ReturnType<NestFastifyApplication['getHttpServer']>;
  let repo: Record<string, jest.SpyInstance>;

  const send = (method: 'put' | 'patch' | 'delete', path: string) =>
    request(server)[method](path).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ctx = await createUsersApp();
    server = ctx.app.getHttpServer();
    token = (await ctx.registerAndLogin()).accessToken;
  });

  beforeEach(() => {
    const real = ctx.app.get(VIEWING_REPOSITORY);
    repo = {
      listForTitle: jest.spyOn(real, 'listForTitle').mockResolvedValue([VIEWING]),
      add: jest.spyOn(real, 'add').mockResolvedValue(VIEWING_CHANGE.DONE),
      changeDate: jest.spyOn(real, 'changeDate').mockResolvedValue(VIEWING_CHANGE.DONE),
      remove: jest.spyOn(real, 'remove').mockResolvedValue(VIEWING_CHANGE.DONE),
      countHistory: jest.spyOn(real, 'countHistory').mockResolvedValue(3),
      listHistory: jest.spyOn(real, 'listHistory').mockResolvedValue([
        {
          viewing: VIEWING,
          mediaItemId: MOVIE_ID,
          state: 'completed',
          rating: 90,
          mediaSummary: {
            id: MOVIE_ID,
            type: MediaType.MOVIE,
            title: 'Movie',
            slug: 'movie',
            poster: null,
          },
        },
      ]),
    };
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await ctx.close();
  });

  it('asks guests to sign in', async () => {
    await ctx.get(PATH).expect(401);
    await ctx.get('/api/me/viewings').expect(401);
    await request(server).put(`${PATH}/${VIEWING_ID}`).expect(401);
  });

  it('lists the viewings of a title', async () => {
    const res = await ctx.get(PATH, token).expect(200);

    expect(res.body.data.viewings).toEqual([{ ...VIEWING, watchedAt: WATCHED_AT.toISOString() }]);
  });

  it('pages through the history', async () => {
    const res = await ctx.get('/api/me/viewings?limit=1&offset=1&type=movie', token).expect(200);

    expect(repo.listHistory).toHaveBeenCalledWith(expect.any(String), 1, 1, {
      type: MediaType.MOVIE,
      search: undefined,
    });
    expect(res.body.data.meta).toMatchObject({ count: 1, total: 3, hasMore: true });
    expect(res.body.data.data[0].viewing.id).toBe(VIEWING_ID);
  });

  it('adds a past viewing with the date it is given', async () => {
    await send('put', `${PATH}/${VIEWING_ID}`)
      .send({ watchedAt: WATCHED_AT.toISOString(), dateKnown: false })
      .expect(200);

    expect(repo.add).toHaveBeenCalledWith(
      expect.objectContaining({ viewingId: VIEWING_ID, watchedAt: WATCHED_AT, dateKnown: false }),
    );
  });

  it('adds a viewing that happened just now when the body is empty', async () => {
    const unsaveItem = jest
      .spyOn(ctx.app.get(SavedItemsService), 'unsaveItem')
      .mockResolvedValue(true);
    const before = Date.now();
    await send('put', `${PATH}/${VIEWING_ID}`).expect(200);

    const { watchedAt } = repo.add.mock.calls[0][0];
    expect(watchedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(unsaveItem).toHaveBeenCalledTimes(2);
  });

  it.each([{ watchedAt: null }, { watchedAt: 'soon' }, { dateKnown: null }])(
    'refuses to add a viewing with %j',
    async (body) => {
      await send('put', `${PATH}/${VIEWING_ID}`).send(body).expect(400);

      expect(repo.add).not.toHaveBeenCalled();
    },
  );

  it('changes a date', async () => {
    await send('patch', `${PATH}/${VIEWING_ID}`)
      .send({ watchedAt: WATCHED_AT.toISOString() })
      .expect(200);

    expect(repo.changeDate).toHaveBeenCalledWith(
      expect.objectContaining({ viewingId: VIEWING_ID, watchedAt: WATCHED_AT }),
    );
  });

  it.each([
    {},
    { watchedAt: 'yesterday' },
    { watchedAt: '2025-02-30' },
    { watchedAt: '2025-W07' },
    { watchedAt: '2999-01-01' },
    { watchedAt: null },
  ])('refuses the date in %j', async (body) => {
    await send('patch', `${PATH}/${VIEWING_ID}`).send(body).expect(400);

    expect(repo.changeDate).not.toHaveBeenCalled();
  });

  it('refuses an id that is not a uuid', async () => {
    await send('put', `${PATH}/one`).expect(400);
    await send('delete', `${PATH}/one`).expect(400);
  });

  it('refuses to delete the only viewing', async () => {
    repo.remove.mockResolvedValue(VIEWING_CHANGE.LAST_VIEWING);

    await send('delete', `${PATH}/${VIEWING_ID}`).expect(409);
  });
});
