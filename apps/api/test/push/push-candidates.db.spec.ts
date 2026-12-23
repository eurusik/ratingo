import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import type { PushRecipient } from '@/modules/user-actions/domain/push/push-candidate.entity';
import { DrizzlePushCandidateRepository } from '@/modules/user-actions/infrastructure/push/drizzle-push-candidate.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const HOUR_MS = 3_600_000;

describeWithDatabase('push candidates on a migrated database', () => {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * HOUR_MS);
  const tag = randomUUID().slice(0, 8);
  const reader = randomUUID();
  const writer = randomUUID();
  const showId = randomUUID();
  const reviewId = randomUUID();
  let client: postgres.Sql;
  let reads: postgres.Sql;
  let candidates: DrizzlePushCandidateRepository;

  async function follow(trigger: string): Promise<string> {
    const [{ id }] = await client`insert into user_subscriptions (user_id, media_item_id, trigger)
      values (${reader}, ${showId}, ${trigger})
      on conflict (user_id, media_item_id, trigger, channel) do update set is_active = true
      returning id`;
    return id;
  }

  async function notify(
    trigger: string,
    payload: Record<string, unknown>,
    { hoursAgo = 1, read = false, handled = false } = {},
  ): Promise<string> {
    const id = randomUUID();
    const subscriptionId = trigger.startsWith('review_') ? null : await follow(trigger);
    const createdAt = new Date(now.getTime() - hoursAgo * HOUR_MS).toISOString();
    await client`insert into user_notifications
      (id, user_id, media_item_id, subscription_id, trigger, payload, is_read, created_at, push_handled_at)
      values (${id}, ${reader}, ${showId}, ${subscriptionId}, ${trigger}, ${JSON.stringify(payload)}::text::jsonb, ${read},
        (${createdAt}::timestamptz at time zone 'UTC'), ${handled ? createdAt : null}::timestamptz)`;
    return id;
  }

  async function notifyReply({ spoiler = false, deleted = false } = {}): Promise<string> {
    const replyId = randomUUID();
    await client`insert into review_replies (id, review_id, user_id, content, has_spoiler, is_deleted)
      values (${replyId}, ${reviewId}, ${writer}, 'Thanks', ${spoiler}, ${deleted})`;
    return notify('review_reply', { reviewId, replyId });
  }

  async function mine(): Promise<PushRecipient | undefined> {
    const recipients = await candidates.findRecipients(dayAgo);
    return recipients.find(({ userId }) => userId === reader);
  }

  const idsOf = async () => (await mine())?.candidates.map(({ id }) => id).sort();

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    reads = postgres(DATABASE_URL as string, { max: 1 });
    candidates = new DrizzlePushCandidateRepository(drizzle(reads, { schema }));
    for (const [id, name] of [
      [reader, 'reader'],
      [writer, 'writer'],
    ]) {
      await client`insert into users (id, email, username)
        values (${id}, ${`${name}${tag}@example.test`}, ${`${name}${tag}`})`;
    }
    await client`insert into media_items (id, type, tmdb_id, title, english_title, slug)
      values (${showId}, 'show', ${810_000_000 + Math.floor(Math.random() * 1_000_000)}, 'Андор', 'Andor', ${`andor-${tag}`})`;
    await client`insert into reviews (id, user_id, media_item_id, content, rating)
      values (${reviewId}, ${reader}, ${showId}, 'review', 80)`;
  });

  beforeEach(async () => {
    await client`insert into push_subscriptions (user_id, endpoint, p256dh, auth, origin, timezone, locale)
      values (${reader}, ${`https://fcm.googleapis.com/${tag}`}, 'p', 'a', 'https://ratingo.test', 'Europe/Kyiv', 'uk')`;
  });

  afterEach(async () => {
    await client`delete from user_notifications where user_id = ${reader}`;
    await client`delete from push_subscriptions where user_id = ${reader}`;
    await client`delete from review_thread_mutes where user_id = ${reader}`;
    await client`update users set notify_discussions = true, is_profile_public = true
      where id in (${reader}, ${writer})`;
  });

  afterAll(async () => {
    await client`delete from media_items where id = ${showId}`;
    await client`delete from users where id in (${reader}, ${writer})`;
    await Promise.all([client.end(), reads.end()]);
  });

  it('reads fresh unread news with the title, the reply and the devices', async () => {
    const replyId = await notifyReply();
    const episodeId = await notify('new_episode', { episodeKey: 'S2E8' });

    const recipient = await mine();
    const byId = new Map(recipient?.candidates.map((candidate) => [candidate.id, candidate]));

    expect(recipient?.devices).toEqual([
      expect.objectContaining({ timezone: 'Europe/Kyiv', locale: 'uk' }),
    ]);
    expect(byId.get(replyId)).toMatchObject({
      title: { title: 'Андор', englishTitle: 'Andor', type: 'show' },
      reply: { reviewId, content: 'Thanks', actorId: writer, actorUsername: `writer${tag}` },
    });
    expect(byId.get(episodeId)).toMatchObject({ payload: { episodeKey: 'S2E8' }, reply: null });
    expect(byId.get(episodeId)?.createdAt).toEqual(new Date(now.getTime() - HOUR_MS));
  });

  it('leaves out read, old and center-only news, and people without fresh news', async () => {
    await notify('new_episode', { episodeKey: 'S1E1' }, { read: true });
    await notify('new_episode', { episodeKey: 'S1E2' }, { hoursAgo: 25 });
    await notify('status_changed', {});
    await notify('review_reaction', { reviewId, actorId: writer });
    await notify('new_episode', { episodeKey: 'S1E3' }, { handled: true });
    expect(await mine()).toBeUndefined();
  });

  it('leaves out a person without a device', async () => {
    await notify('new_episode', { episodeKey: 'S1E1' });
    await client`delete from push_subscriptions where user_id = ${reader}`;
    expect(await mine()).toBeUndefined();
  });

  it('leaves out deleted replies, muted threads and people who turned replies off', async () => {
    const episode = await notify('new_episode', { episodeKey: 'S1E1' });
    await notifyReply({ deleted: true });
    expect(await idsOf()).toEqual([episode]);

    const reply = await notifyReply();
    expect(await idsOf()).toEqual([episode, reply].sort());

    await client`update users set notify_discussions = false where id = ${reader}`;
    expect(await idsOf()).toEqual([episode]);

    await client`update users set notify_discussions = true where id = ${reader}`;
    await client`insert into review_thread_mutes (user_id, review_id) values (${reader}, ${reviewId})`;
    expect(await idsOf()).toEqual([episode]);
  });

  it('hides the name of a private profile', async () => {
    await client`update users set is_profile_public = false where id = ${writer}`;
    await notifyReply();
    expect((await mine())?.candidates[0].reply?.actorUsername).toBeNull();
  });

  it('claims a row once and never a read one', async () => {
    const fresh = await notify('new_episode', { episodeKey: 'S1E1' });
    const read = await notify('new_episode', { episodeKey: 'S1E2' }, { read: true });
    await expect(candidates.claim([fresh, read], now)).resolves.toEqual([fresh]);
    await expect(candidates.claim([fresh, read], now)).resolves.toEqual([]);
  });

  it('drops waiting news of a title the person unfollowed', async () => {
    await notify('new_episode', { episodeKey: 'S1E1' });
    const season = await notify('new_season', { seasonNumber: 1 });
    await candidates.skipTitle(reader, showId, ['new_episode'], now);
    const waiting = (await mine())?.candidates.filter(({ handledAt }) => handledAt === null);
    expect(waiting?.map(({ id }) => id)).toEqual([season]);
  });
});
