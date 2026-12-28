import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import * as request from 'supertest';

import { SavedItemsService } from '../src/modules/user-actions/public';
import {
  REWATCH_CHANGE,
  REWATCH_REPOSITORY,
  type RewatchChange,
} from '../src/modules/user-media/domain/repositories/rewatch.repository.interface';

import { testUuid } from './support/test-uuid';
import { createUsersApp, type UsersE2eContext } from './users/_harness';

const SHOW_ID = testUuid('rewatched-show');
const VIEWING_ID = testUuid('rewatch');
const PATH = `/api/user-media/${SHOW_ID}/rewatches/${VIEWING_ID}`;

const REQUESTS = [
  ['put', PATH, 'start'],
  ['post', `${PATH}/stop`, 'stop'],
  ['delete', PATH, 'cancel'],
] as const;

describe('Rewatches e2e', () => {
  let ctx: UsersE2eContext;
  let token: string;
  let server: ReturnType<NestFastifyApplication['getHttpServer']>;
  let repo: Record<'start' | 'stop' | 'cancel', jest.SpyInstance>;
  let unsaveItem: jest.SpyInstance;

  const send = (method: 'put' | 'post' | 'delete', path: string) =>
    request(server)[method](path).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    ctx = await createUsersApp();
    server = ctx.app.getHttpServer();
    token = (await ctx.registerAndLogin()).accessToken;
  });

  beforeEach(() => {
    const real = ctx.app.get(REWATCH_REPOSITORY);
    const done = { change: REWATCH_CHANGE.DONE, transition: null };
    repo = {
      start: jest.spyOn(real, 'start').mockResolvedValue(done),
      stop: jest.spyOn(real, 'stop').mockResolvedValue(done),
      cancel: jest.spyOn(real, 'cancel').mockResolvedValue(done),
    };
    unsaveItem = jest.spyOn(ctx.app.get(SavedItemsService), 'unsaveItem').mockResolvedValue(true);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await ctx.close();
  });

  it.each(REQUESTS)('asks guests to sign in: %s %s', async (method, path, action) => {
    await request(server)[method](path).expect(401);

    expect(repo[action]).not.toHaveBeenCalled();
  });

  it.each(REQUESTS)('changes the rewatch of the signed-in person: %s %s', async (...args) => {
    const [method, path, action] = args;
    await send(method, path).expect(204);

    expect(repo[action]).toHaveBeenCalledWith(
      { userId: expect.any(String), mediaItemId: SHOW_ID, viewingId: VIEWING_ID },
      expect.any(Date),
    );
  });

  it('takes the show off both saved lists only when it starts', async () => {
    await send('put', PATH).expect(204);
    expect(unsaveItem).toHaveBeenCalledTimes(2);

    await send('post', `${PATH}/stop`).expect(204);
    await send('delete', PATH).expect(204);
    expect(unsaveItem).toHaveBeenCalledTimes(2);
  });

  it.each<[RewatchChange, number]>([
    [REWATCH_CHANGE.NOT_A_SHOW, 400],
    [REWATCH_CHANGE.NOT_WATCHED, 409],
    [REWATCH_CHANGE.NO_EPISODES, 409],
    [REWATCH_CHANGE.ANOTHER_ACTIVE, 409],
    [REWATCH_CHANGE.ID_TAKEN, 409],
  ])('refuses to start: %s is %i', async (change, status) => {
    repo.start.mockResolvedValue({ change, transition: null });

    await send('put', PATH).expect(status);

    expect(unsaveItem).not.toHaveBeenCalled();
  });

  it('does not find a rewatch that never was', async () => {
    repo.stop.mockResolvedValue({ change: REWATCH_CHANGE.NOT_FOUND, transition: null });

    await send('post', `${PATH}/stop`).expect(404);
  });

  it('refuses an id that is not a uuid', async () => {
    await send('put', `/api/user-media/${SHOW_ID}/rewatches/one`).expect(400);
    await send('delete', `/api/user-media/show/rewatches/${VIEWING_ID}`).expect(400);

    expect(repo.start).not.toHaveBeenCalled();
    expect(repo.cancel).not.toHaveBeenCalled();
  });
});
