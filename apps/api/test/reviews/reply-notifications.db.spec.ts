import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { ReviewReplyNotifier } from '@/modules/user-actions/application/review-reply-notifier.service';
import { ReviewReplyContextQuery } from '@/modules/user-actions/infrastructure/queries/review-reply-context.query';
import { DrizzleUserNotificationRepository } from '@/modules/user-actions/infrastructure/repositories/drizzle-user-notification.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const DAY_MS = 86_400_000;

describeWithDatabase('review reply notifications on a migrated database', () => {
  let client: postgres.Sql;
  let notifier: ReviewReplyNotifier;
  let contextQuery: ReviewReplyContextQuery;
  const now = new Date();

  const names = ['author', 'oleh', 'marta', 'quiet', 'muter'] as const;
  const id = Object.fromEntries(names.map((name) => [name, randomUUID()])) as Record<
    (typeof names)[number],
    string
  >;
  const tag = randomUUID().slice(0, 8);
  const username = (name: string): string => `${name}${tag}`;
  const mediaItemId = randomUUID();
  const reviewId = randomUUID();
  const deletedReviewId = randomUUID();

  async function reply(
    authorId: string,
    options: {
      review?: string;
      parent?: string;
      replyTo?: string;
      daysAgo?: number;
      deleted?: boolean;
    } = {},
  ): Promise<string> {
    const replyId = randomUUID();
    const createdAt = new Date(now.getTime() - (options.daysAgo ?? 0) * DAY_MS);
    await client`insert into review_replies
      (id, review_id, user_id, parent_reply_id, reply_to_username, content, is_deleted, created_at)
      values (${replyId}, ${options.review ?? reviewId}, ${authorId}, ${options.parent ?? null},
        ${options.replyTo ?? null}, 'text', ${options.deleted ?? false}, ${createdAt.toISOString()}::timestamptz)`;
    return replyId;
  }

  async function notificationsOf(
    replyId: string,
  ): Promise<{ user_id: string; is_read: boolean }[]> {
    return client`select user_id, is_read from user_notifications
      where trigger::text = 'review_reply' and payload->>'replyId' = ${replyId}
      order by user_id`;
  }

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    const db = drizzle(client, { schema });
    contextQuery = new ReviewReplyContextQuery(db);
    notifier = new ReviewReplyNotifier(contextQuery, new DrizzleUserNotificationRepository(db), {
      now: () => now,
    });

    for (const name of names) {
      await client`insert into users (id, email, username, notify_discussions)
        values (${id[name]}, ${`${name}${tag}@example.test`}, ${username(name)}, ${name !== 'quiet'})`;
    }
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${800_000_000 + Math.floor(Math.random() * 1_000_000)}, 'Notified', ${`notified-${tag}`})`;
    await client`insert into reviews (id, user_id, media_item_id, content, rating)
      values (${reviewId}, ${id.author}, ${mediaItemId}, 'review', 80)`;
    await client`insert into reviews (id, user_id, media_item_id, content, rating, is_deleted)
      values (${deletedReviewId}, ${id.author}, ${mediaItemId}, 'gone', 60, true)`;
  });

  afterAll(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id in ${client(Object.values(id))}`;
    await client.end();
  });

  it('notifies the review author about a reply to the review', async () => {
    const replyId = await reply(id.oleh);

    await notifier.notifyReply(replyId);

    expect(await notificationsOf(replyId)).toEqual([{ user_id: id.author, is_read: false }]);
  });

  it('notifies the answered author in a branch, found through the parent reply', async () => {
    const root = await reply(id.oleh);
    const answer = await reply(id.marta, { parent: root });

    const context = await contextQuery.findByReply(answer);
    await notifier.notifyReply(answer);

    expect(context?.answeredAuthorId).toBe(id.oleh);
    expect((await notificationsOf(answer)).map((row) => row.user_id).sort()).toEqual(
      [id.author, id.oleh].sort(),
    );
  });

  it('finds the answered author by the @username inside a branch', async () => {
    const root = await reply(id.oleh);
    await reply(id.marta, { parent: root });
    const answer = await reply(id.oleh, { parent: root, replyTo: username('marta') });

    expect((await contextQuery.findByReply(answer))?.answeredAuthorId).toBe(id.marta);
  });

  it('never notifies yourself, and sends one row when both rules hit one person', async () => {
    const selfReply = await reply(id.author);
    await notifier.notifyReply(selfReply);
    expect(await notificationsOf(selfReply)).toEqual([]);

    const root = await reply(id.author);
    const answer = await reply(id.oleh, { parent: root });
    await notifier.notifyReply(answer);
    expect(await notificationsOf(answer)).toEqual([{ user_id: id.author, is_read: false }]);
  });

  it('skips a muted thread and a person with discussions turned off', async () => {
    await client`insert into review_thread_mutes (user_id, review_id) values (${id.muter}, ${reviewId})`;
    const mutedRoot = await reply(id.muter);
    const toMuter = await reply(id.oleh, { parent: mutedRoot });
    const quietRoot = await reply(id.quiet);
    const toQuiet = await reply(id.oleh, { parent: quietRoot });

    await notifier.notifyReply(toMuter);
    await notifier.notifyReply(toQuiet);

    expect((await notificationsOf(toMuter)).map((row) => row.user_id)).toEqual([id.author]);
    expect((await notificationsOf(toQuiet)).map((row) => row.user_id)).toEqual([id.author]);
  });

  it('creates nothing for a deleted reply or a reply under a deleted review', async () => {
    const deletedReply = await reply(id.oleh, { deleted: true });
    const underDeletedReview = await reply(id.oleh, { review: deletedReviewId });

    await expect(notifier.notifyReply(deletedReply)).resolves.toBe(0);
    await expect(notifier.notifyReply(underDeletedReview)).resolves.toBe(0);
  });

  it('backfills once: unread for the last 7 days, read before that, nothing twice', async () => {
    const recent = await reply(id.marta, { daysAgo: 2 });
    const older = await reply(id.marta, { daysAgo: 12 });
    const tooOld = await reply(id.marta, { daysAgo: 40 });

    await notifier.backfill({ sinceDays: 30, unreadDays: 7 });
    const second = await notifier.backfill({ sinceDays: 30, unreadDays: 7 });

    expect(second.created).toBe(0);
    expect(await notificationsOf(recent)).toEqual([{ user_id: id.author, is_read: false }]);
    expect(await notificationsOf(older)).toEqual([{ user_id: id.author, is_read: true }]);
    expect(await notificationsOf(tooOld)).toEqual([]);

    const [row] = await client<{ same_time: boolean }[]>`select
        abs(extract(epoch from n.created_at - (r.created_at at time zone 'UTC'))) < 0.001 as same_time
      from user_notifications n
      join review_replies r on r.id::text = n.payload->>'replyId'
      where r.id = ${older}`;
    expect(row.same_time).toBe(true);
  });
});
