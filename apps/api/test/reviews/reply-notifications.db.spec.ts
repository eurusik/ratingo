import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { DrizzleReviewReplyRepository } from '@/modules/reviews/infrastructure/repositories/drizzle-review-reply.repository';
import { NotificationsService } from '@/modules/user-actions/application/notifications.service';
import { ReviewReplyNotifier } from '@/modules/user-actions/application/review-reply-notifier.service';
import type { IPersonWorkNotificationRepository } from '@/modules/user-actions/domain/repositories/person-work-notification.repository.interface';
import { NotificationsFeedQuery } from '@/modules/user-actions/infrastructure/queries/notifications-feed.query';
import { ReviewReplyContextQuery } from '@/modules/user-actions/infrastructure/queries/review-reply-context.query';
import { DrizzleUserNotificationRepository } from '@/modules/user-actions/infrastructure/repositories/drizzle-user-notification.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const DAY_MS = 86_400_000;

describeWithDatabase('review reply notifications on a migrated database', () => {
  let client: postgres.Sql;
  let notifier: ReviewReplyNotifier;
  let contextQuery: ReviewReplyContextQuery;
  let notifications: NotificationsService;
  let replies: DrizzleReviewReplyRepository;
  const now = new Date();

  const names = ['author', 'oleh', 'marta', 'quiet', 'muter', 'host', 'hidden'] as const;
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
      spoiler?: boolean;
      content?: string;
    } = {},
  ): Promise<string> {
    const replyId = randomUUID();
    const createdAt = new Date(now.getTime() - (options.daysAgo ?? 0) * DAY_MS);
    await client`insert into review_replies
      (id, review_id, user_id, parent_reply_id, reply_to_username, content, has_spoiler, is_deleted, created_at)
      values (${replyId}, ${options.review ?? reviewId}, ${authorId}, ${options.parent ?? null},
        ${options.replyTo ?? null}, ${options.content ?? 'text'}, ${options.spoiler ?? false},
        ${options.deleted ?? false}, ${createdAt.toISOString()}::timestamptz)`;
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
    replies = new DrizzleReviewReplyRepository(db);
    const repository = new DrizzleUserNotificationRepository(db, new NotificationsFeedQuery(db));
    notifier = new ReviewReplyNotifier(contextQuery, repository, { now: () => now });
    notifications = new NotificationsService(repository, {
      findFollowedPeople: async () => new Map(),
    } as unknown as IPersonWorkNotificationRepository);

    for (const name of names) {
      await client`insert into users (id, email, username, notify_discussions)
        values (${id[name]}, ${`${name}${tag}@example.test`}, ${username(name)}, ${name !== 'quiet'})`;
      if (name === 'hidden') {
        await client`update users set is_profile_public = false where id = ${id.hidden}`;
      }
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

  it('accepts an @username only from the review author or a reply author of the thread', async () => {
    await reply(id.marta, { daysAgo: 0.01 });

    await expect(replies.findThreadParticipantUsername(reviewId, username('marta'))).resolves.toBe(
      username('marta'),
    );
    await expect(replies.findThreadParticipantUsername(reviewId, username('author'))).resolves.toBe(
      username('author'),
    );
    await expect(
      replies.findThreadParticipantUsername(reviewId, username('hidden')),
    ).resolves.toBeNull();
    await expect(
      replies.findThreadParticipantUsername(deletedReviewId, username('marta')),
    ).resolves.toBeNull();
  });

  it('hides the @username of a private profile when listing replies', async () => {
    const mention = await reply(id.oleh, { replyTo: username('hidden') });
    const open = await reply(id.oleh, { replyTo: username('marta') });

    const listed = await replies.findByReview(reviewId);
    const byId = new Map(listed.map((item) => [item.id, item]));

    expect(byId.get(mention)?.replyToIsPublic).toBe(false);
    expect(byId.get(open)?.replyToIsPublic).toBe(true);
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
    const root = await reply(id.oleh, { daysAgo: 0.003 });
    await reply(id.marta, { parent: root, daysAgo: 0.002 });
    const answer = await reply(id.oleh, {
      parent: root,
      replyTo: username('marta'),
      daysAgo: 0.001,
    });

    expect((await contextQuery.findByReply(answer))?.answeredAuthorId).toBe(id.marta);
  });

  it('ignores an @username of someone who joined the thread only later', async () => {
    const early = await reply(id.oleh, { replyTo: username('marta'), daysAgo: 2 });
    await reply(id.marta, { daysAgo: 1 });

    expect((await contextQuery.findByReply(early))?.answeredAuthorId).toBeNull();
    await notifier.notifyReply(early);
    expect(await notificationsOf(early)).toEqual([{ user_id: id.author, is_read: false }]);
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

  it('pages the backfill without repeating a reply whose time has microseconds', async () => {
    const replyId = randomUUID();
    await client`insert into review_replies (id, review_id, user_id, content, created_at)
      values (${replyId}, ${reviewId}, ${id.oleh}, 'micro', now() - interval '1 hour' + interval '123 microseconds')`;
    const since = new Date(now.getTime() - 2 * DAY_MS);

    const pages: string[] = [];
    let after: { repliedAt: Date; replyId: string } | null = null;
    for (;;) {
      const page = await contextQuery.listSince(since, after, 1);
      if (page.length === 0) break;
      pages.push(page[0].replyId);
      after = { repliedAt: page[0].repliedAt, replyId: page[0].replyId };
    }

    expect(new Set(pages).size).toBe(pages.length);
    expect(pages).toContain(replyId);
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

  describe('the notification list of a review author', () => {
    const hostReviewId = randomUUID();

    beforeAll(async () => {
      await client`insert into reviews (id, user_id, media_item_id, content, rating)
        values (${hostReviewId}, ${id.host}, ${mediaItemId}, 'host review', 70)`;
    });

    const threadIds: string[] = [];

    it('shows an unread thread as one item with the newest reply and the first new one', async () => {
      for (const [author, minutesAgo] of [
        [id.oleh, 30],
        [id.marta, 20],
        [id.oleh, 10],
      ] as const) {
        const replyId = await reply(author, { review: hostReviewId, daysAgo: minutesAgo / 1440 });
        threadIds.push(replyId);
        await notifier.notifyReply(replyId);
      }
      const latest = await reply(id.hidden, {
        review: hostReviewId,
        spoiler: true,
        content: 'ending spoiler',
        daysAgo: 5 / 1440,
      });
      threadIds.push(latest);
      const beforeLatest = await notifications.getUnreadSummary(id.host);
      await notifier.notifyReply(latest);
      const afterLatest = await notifications.getUnreadSummary(id.host);

      expect(beforeLatest.unreadCount).toBe(1);
      expect(afterLatest.unreadCount).toBe(1);
      expect(afterLatest.latestUnreadAt?.getTime()).toBeGreaterThan(
        beforeLatest.latestUnreadAt?.getTime() ?? Infinity,
      );

      const list = await notifications.listWithMedia(id.host, 20, 0);

      expect(afterLatest.latestUnreadAt).toEqual(list.data[0].createdAt);
      expect(list.total).toBe(1);
      expect(list.unreadCount).toBe(1);
      expect(list.data).toHaveLength(1);
      expect(list.data[0].isRead).toBe(false);
      expect(list.data[0].reply).toMatchObject({
        reviewId: hostReviewId,
        replyId: latest,
        reason: 'your_review',
        actor: { id: id.hidden, username: null, avatarUrl: null, anonymous: true },
        othersCount: 2,
        excerpt: null,
        hasSpoiler: true,
        firstUnreadReplyId: threadIds[0],
        threadMuted: false,
      });
    });

    it('keeps the thread as one item once it is read', async () => {
      const before = await notifications.listWithMedia(id.host, 20, 0);

      await expect(notifications.markAsRead(before.data[0].id, id.host)).resolves.toBe(true);

      const after = await notifications.listWithMedia(id.host, 20, 0);
      expect(after.unreadCount).toBe(0);
      expect(after.total).toBe(1);
      expect(after.data[0].isRead).toBe(true);
      expect(after.data[0].reply).toMatchObject({ othersCount: 2, firstUnreadReplyId: null });
      await expect(notifications.getUnreadSummary(id.host)).resolves.toEqual({
        unreadCount: 0,
        latestUnreadAt: null,
      });
      await expect(notifications.listWithMedia(id.host, 20, 0, true)).resolves.toMatchObject({
        total: 0,
        data: [],
      });
    });

    it('counts only the new people while unread, then everyone in the thread', async () => {
      const fresh = await reply(id.marta, { review: hostReviewId, content: 'one more thing' });
      await notifier.notifyReply(fresh);

      const unread = await notifications.listWithMedia(id.host, 20, 0);
      expect(unread.total).toBe(1);
      expect(unread.unreadCount).toBe(1);
      expect(unread.data[0].reply).toMatchObject({
        replyId: fresh,
        actor: { id: id.marta, anonymous: false },
        othersCount: 0,
        excerpt: 'one more thing',
        firstUnreadReplyId: fresh,
      });

      await notifications.markAsRead(unread.data[0].id, id.host);
      const read = await notifications.listWithMedia(id.host, 20, 0);
      expect(read.data[0].reply).toMatchObject({ replyId: fresh, othersCount: 2 });
    });

    it('marks a muted thread without hiding it', async () => {
      await client`insert into review_thread_mutes (user_id, review_id) values (${id.host}, ${hostReviewId})`;

      const list = await notifications.listWithMedia(id.host, 20, 0);

      expect(list.total).toBe(1);
      expect(list.data[0].reply?.threadMuted).toBe(true);
    });

    it('drops deleted replies from the thread and the thread with its review', async () => {
      const before = await notifications.listWithMedia(id.host, 20, 0);
      const newest = before.data[0].reply?.replyId as string;

      await client`update review_replies set is_deleted = true where id = ${newest}`;
      const withoutReply = await notifications.listWithMedia(id.host, 20, 0);
      expect(withoutReply.total).toBe(1);
      expect(withoutReply.data[0].reply?.replyId).toBe(threadIds[threadIds.length - 1]);

      await client`update reviews set is_deleted = true where id = ${hostReviewId}`;
      const withoutReview = await notifications.listWithMedia(id.host, 20, 0);
      expect(withoutReview.total).toBe(0);
      expect(withoutReview.data).toEqual([]);
    });
  });
});
