import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { DrizzleSignedInDevicesAdapter } from '@/modules/auth/infrastructure/adapters/drizzle-signed-in-devices.adapter';
import { type PushDeviceRegistration } from '@/modules/user-actions/domain/push/push-device.entity';
import { DrizzlePushDeviceRepository } from '@/modules/user-actions/infrastructure/push/drizzle-push-device.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const LOCK_SETTLE_MS = 200;
const MONDAY = new Date('2026-12-21T10:00:00Z');
const TUESDAY = new Date('2026-12-22T10:00:00Z');

describeWithDatabase('push devices on a migrated database', () => {
  const tag = randomUUID();
  const oleh = randomUUID();
  const marta = randomUUID();
  let client: postgres.Sql;
  let reader: postgres.Sql;
  let devices: DrizzlePushDeviceRepository;
  let signedIn: DrizzleSignedInDevicesAdapter;

  const device = (name: string): PushDeviceRegistration => ({
    endpoint: `https://fcm.googleapis.com/${tag}/${name}`,
    p256dh: 'p',
    auth: 'a',
    origin: 'https://ratingo.test',
    timezone: 'Europe/Kyiv',
    locale: 'uk',
  });
  const sessionOf = new Map<string, string>();
  const register = (userId: string, registration: PushDeviceRegistration, now: Date) =>
    devices.registerForLiveSession(
      { userId, sessionId: sessionOf.get(userId) as string },
      registration,
      now,
    );
  const startSession = async (userId: string) => {
    const sessionId = randomUUID();
    await client`insert into refresh_tokens (id, user_id, token_hash, expires_at)
      values (${sessionId}, ${userId}, 'hash', now() + interval '1 day')`;
    sessionOf.set(userId, sessionId);
  };
  const rowsOf = (userId: string) =>
    reader`select endpoint, created_at, last_seen_at, active_at, timezone
      from push_subscriptions where user_id = ${userId} order by endpoint`;

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    reader = postgres(DATABASE_URL as string, { max: 1 });
    const db = drizzle(client, { schema });
    devices = new DrizzlePushDeviceRepository(db);
    signedIn = new DrizzleSignedInDevicesAdapter(db);
    for (const id of [oleh, marta]) {
      await client`insert into users (id, email, username)
        values (${id}, ${`${id}@example.test`}, ${id})`;
      await startSession(id);
    }
  });

  afterEach(() => client`delete from push_subscriptions where user_id in (${oleh}, ${marta})`);

  afterAll(async () => {
    await client`delete from users where id in (${oleh}, ${marta})`;
    await Promise.all([client.end(), reader.end()]);
  });

  it('refreshes the same device and keeps the day it was switched on', async () => {
    await register(oleh, device('phone'), MONDAY);
    await register(oleh, { ...device('phone'), timezone: 'Europe/London' }, TUESDAY);

    const rows = await rowsOf(oleh);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      created_at: MONDAY,
      last_seen_at: TUESDAY,
      timezone: 'Europe/London',
    });
  });

  it('hands a shared browser to the new person as a new device', async () => {
    await register(oleh, device('shared'), MONDAY);
    await register(marta, device('shared'), TUESDAY);

    expect(await rowsOf(oleh)).toHaveLength(0);
    expect((await rowsOf(marta))[0]).toMatchObject({ created_at: TUESDAY });
  });

  it('keeps the most recently opened devices', async () => {
    await register(oleh, device('old'), MONDAY);
    await register(oleh, device('new'), TUESDAY);
    await register(marta, device('other'), MONDAY);

    await expect(devices.keepNewest(oleh, 1)).resolves.toBe(1);

    expect((await rowsOf(oleh)).map((row) => row.endpoint)).toEqual([device('new').endpoint]);
    expect(await rowsOf(marta)).toHaveLength(1);
  });

  it('writes presence only when the stored one is old enough', async () => {
    await register(oleh, device('phone'), MONDAY);

    await devices.markActive(oleh, TUESDAY, MONDAY);
    expect((await rowsOf(oleh))[0].active_at).toEqual(MONDAY);

    await devices.markActive(oleh, TUESDAY, TUESDAY);
    expect((await rowsOf(oleh))[0].active_at).toEqual(TUESDAY);
  });

  it('forgets every device when all sessions end', async () => {
    await register(oleh, device('phone'), MONDAY);
    await register(oleh, device('laptop'), MONDAY);
    await register(marta, device('other'), MONDAY);

    await signedIn.forgetAll(oleh);

    expect(await rowsOf(oleh)).toHaveLength(0);
    expect(await rowsOf(marta)).toHaveLength(1);
  });

  it('refuses a device of an ended session or of somebody else’s session', async () => {
    const stolen = { userId: marta, sessionId: sessionOf.get(oleh) as string };
    await expect(devices.registerForLiveSession(stolen, device('x'), MONDAY)).resolves.toBe(false);

    await client`update refresh_tokens set revoked_at = now() where user_id = ${oleh}`;
    await expect(register(oleh, device('phone'), MONDAY)).resolves.toBe(false);
    expect(await rowsOf(oleh)).toHaveLength(0);
    await startSession(oleh);
  });

  it('leaves no device when sessions end during its registration', async () => {
    const blocker = postgres(DATABASE_URL as string, { max: 1 });
    let release = () => {};
    const isReleased = new Promise<void>((resolve) => (release = resolve));
    let hold = () => {};
    const isHeld = new Promise<void>((resolve) => (hold = resolve));
    const { endpoint } = device('phone');
    const blocking = blocker.begin(async (tx) => {
      await tx`insert into push_subscriptions
        (user_id, endpoint, p256dh, auth, origin, timezone, locale, created_at, last_seen_at, active_at)
        values (${marta}, ${endpoint}, 'p', 'a', 'https://ratingo.test', 'UTC', 'uk', now(), now(), now())`;
      hold();
      await isReleased;
      await tx`delete from push_subscriptions where endpoint = ${endpoint}`;
    });
    await isHeld;

    const registering = register(oleh, device('phone'), MONDAY);
    await sleep(LOCK_SETTLE_MS);
    const isRevoked = jest.fn();
    const revoking = reader`update refresh_tokens set revoked_at = now()
      where user_id = ${oleh}`.then(isRevoked);
    await sleep(LOCK_SETTLE_MS);
    expect(isRevoked).not.toHaveBeenCalled();

    release();
    await Promise.all([blocking, registering, revoking]);
    await signedIn.forgetAll(oleh);

    expect(await rowsOf(oleh)).toHaveLength(0);
    await blocker.end();
    await startSession(oleh);
  });
});
