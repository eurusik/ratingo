import { type INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { generateVAPIDKeys } from 'web-push';

import { AuthModule } from '../../src/modules/auth/auth.module';
import { OAUTH_ACCOUNTS_REPOSITORY } from '../../src/modules/auth/domain/repositories/oauth-accounts.repository.interface';
import {
  type IRefreshTokensRepository,
  REFRESH_TOKENS_REPOSITORY,
} from '../../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import {
  type PushDeviceOwner,
  type PushDeviceRegistration,
} from '../../src/modules/user-actions/domain/push/push-device.entity';
import { PUSH_DEVICE_REPOSITORY } from '../../src/modules/user-actions/domain/push/push-device.repository.interface';
import { UserActionsModule } from '../../src/modules/user-actions/user-actions.module';
import { USERS_REPOSITORY } from '../../src/modules/users/domain/repositories/users.repository.interface';
import { UsersModule } from '../../src/modules/users/users.module';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';
import { InMemoryOAuthAccountsRepository } from '../support/in-memory-oauth-accounts.repository';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from '../users/_fakes';

const VAPID_ENV = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;
const PASSWORD = 'S3curePassw0rd';
const DEVICE: PushDeviceRegistration = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/device-1',
  p256dh: 'p'.repeat(87),
  auth: 'a'.repeat(22),
  origin: 'https://ratingo.test',
  timezone: 'Europe/Kyiv',
  locale: 'uk',
};

describe('Push devices e2e', () => {
  const keys = generateVAPIDKeys();
  const stored = new Map<string, PushDeviceRegistration & { userId: string }>();
  let app: INestApplication;

  const http = () => request(app.getHttpServer());

  async function start(env: Partial<Record<(typeof VAPID_ENV)[number], string>>): Promise<void> {
    for (const name of VAPID_ENV) delete process.env[name];
    Object.assign(process.env, env);
    const moduleFixture = await createE2eTestingModule({
      imports: [AuthModule, UsersModule, UserActionsModule],
    })
      .overrideProvider(USERS_REPOSITORY)
      .useClass(InMemoryUsersRepository)
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useClass(InMemoryRefreshTokensRepository)
      .overrideProvider(OAUTH_ACCOUNTS_REPOSITORY)
      .useClass(InMemoryOAuthAccountsRepository)
      .overrideProvider(PUSH_DEVICE_REPOSITORY)
      .useValue({
        registerForLiveSession: async (
          { userId, sessionId }: PushDeviceOwner,
          device: PushDeviceRegistration,
        ) => {
          const session = await app
            .get<IRefreshTokensRepository>(REFRESH_TOKENS_REPOSITORY)
            .findById(sessionId);
          if (!session || session.revokedAt) return false;
          stored.set(device.endpoint, { ...device, userId });
          return true;
        },
        keepNewest: async () => 0,
        remove: async (userId: string, endpoint: string) =>
          stored.get(endpoint)?.userId === userId && stored.delete(endpoint),
        removeByIds: async () => {},
        markActive: async () => {},
      })
      .compile();
    app = await createE2eApp(moduleFixture);
  }

  async function signIn(name: string): Promise<string> {
    const email = `${name}@example.com`;
    await http().post('/api/auth/register').send({ email, username: name, password: PASSWORD });
    const login = await http().post('/api/auth/login').send({ email, password: PASSWORD });
    return `Bearer ${login.body.data.accessToken}`;
  }

  afterEach(async () => {
    stored.clear();
    for (const name of VAPID_ENV) delete process.env[name];
    await app.close();
  });

  describe('with server keys', () => {
    beforeEach(() =>
      start({
        VAPID_PUBLIC_KEY: keys.publicKey,
        VAPID_PRIVATE_KEY: keys.privateKey,
        VAPID_SUBJECT: 'https://ratingo.test',
      }),
    );

    it('gives a signed-in person the public key only', async () => {
      const token = await signIn('viewer');
      await http().get('/api/me/push/config').expect(401);
      const response = await http()
        .get('/api/me/push/config')
        .set('Authorization', token)
        .expect(200);
      expect(response.body.data).toEqual({ publicKey: keys.publicKey });
      expect(response.text).not.toContain(keys.privateKey);
    });

    it('registers a device and lets only its owner remove it', async () => {
      const owner = await signIn('owner');
      const stranger = await signIn('stranger');
      const remove = (token: string) =>
        http()
          .post('/api/me/push/device/remove')
          .set('Authorization', token)
          .send({ endpoint: DEVICE.endpoint })
          .expect(200);

      await http().put('/api/me/push/device').set('Authorization', owner).send(DEVICE).expect(200);
      expect(stored.get(DEVICE.endpoint)).toMatchObject(DEVICE);

      expect((await remove(stranger)).body.data).toEqual({ success: false });
      expect((await remove(owner)).body.data).toEqual({ success: true });
      expect(stored.size).toBe(0);
    });

    it('does not take a device back after its sessions ended', async () => {
      const token = await signIn('leaver');
      await http().post('/api/auth/logout').set('Authorization', token).expect(204);
      await http().put('/api/me/push/device').set('Authorization', token).send(DEVICE).expect(401);
      expect(stored.size).toBe(0);
    });

    it.each([
      ['an address that is not a push service', { endpoint: 'https://169.254.169.254/latest' }],
      ['an unknown time zone', { timezone: 'Mars/Olympus' }],
      ['an unknown language', { locale: 'ru' }],
      ['an origin with a path', { origin: 'https://ratingo.test/x' }],
      ['a malformed key', { p256dh: 'short' }],
    ])('refuses %s', async (_case, change) => {
      const token = await signIn('viewer');
      await http()
        .put('/api/me/push/device')
        .set('Authorization', token)
        .send({ ...DEVICE, ...change })
        .expect(400);
      expect(stored.size).toBe(0);
    });
  });

  it('says there is no push and refuses devices without server keys', async () => {
    await start({});
    const token = await signIn('viewer');
    const config = await http().get('/api/me/push/config').set('Authorization', token).expect(200);
    expect(config.body.data).toEqual({ publicKey: null });
    await http().put('/api/me/push/device').set('Authorization', token).send(DEVICE).expect(422);
  });
});
