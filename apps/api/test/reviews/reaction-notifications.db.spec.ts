import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import type { ReactionTarget, ReactionType } from '@/modules/shared/contracts';
import { DrizzleReviewReactionRepository } from '@/modules/reviews/infrastructure/repositories/drizzle-review-reaction.repository';
import { ReviewReactorsQuery } from '@/modules/reviews/infrastructure/queries/review-reactors.query';
import { NotificationsService } from '@/modules/user-actions/application/notifications.service';
import { ReviewReactionNotifier } from '@/modules/user-actions/application/review-reaction-notifier.service';
import type { IPersonWorkNotificationRepository } from '@/modules/user-actions/domain/repositories/person-work-notification.repository.interface';
import type { NotificationWithMedia } from '@/modules/user-actions/domain/repositories/user-notification.repository.interface';
import { NotificationsFeedQuery } from '@/modules/user-actions/infrastructure/queries/notifications-feed.query';
import { ReviewReactionContextQuery } from '@/modules/user-actions/infrastructure/queries/review-reaction-context.query';
import { DrizzleUserNotificationRepository } from '@/modules/user-actions/infrastructure/repositories/drizzle-user-notification.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const MINUTE_MS = 60_000;

describeWithDatabase('review reaction notifications on a migrated database', () => {
  let client: postgres.Sql;
  let reactions: DrizzleReviewReactionRepository;
  let notifier: ReviewReactionNotifier;
  let notifications: NotificationsService;

  const names = ['author', 'oleh', 'marta', 'sofiia', 'hidden'] as const;
  type Name = (typeof names)[number];
  const id = Object.fromEntries(names.map((name) => [name, randomUUID()])) as Record<Name, string>;
  const tag = randomUUID().slice(0, 8);
  const username = (name: Name): string => `${name}${tag}`;
  const mediaItemId = randomUUID();
  const reviewId = randomUUID();
  const replyId = randomUUID();
  const review: ReactionTarget = { kind: 'review', id: reviewId };
  const reply: ReactionTarget = { kind: 'reply', id: replyId };

  async function react(
    name: Name,
    target: ReactionTarget,
    reaction: ReactionType,
    minutesAgo?: number,
  ): Promise<number> {
    await reactions.add(target, id[name], reaction);
    const created = await notifier.notifyReaction(target, id[name]);
    if (created > 0 && minutesAgo !== undefined) {
      const at = new Date(Date.now() - minutesAgo * MINUTE_MS).toISOString();
      await client`update user_notifications set created_at = ${at}::timestamptz at time zone 'UTC'
        where user_id = ${id.author} and payload->>'actorId' = ${id[name]}
          and coalesce(payload->>'replyId', payload->>'reviewId') = ${target.id}`;
    }
    return created;
  }

  async function otherNews(minutesAgo: number): Promise<string> {
    const newsId = randomUUID();
    const at = new Date(Date.now() - minutesAgo * MINUTE_MS).toISOString();
    await client`insert into user_notifications (id, user_id, media_item_id, trigger, payload, created_at)
      values (${newsId}, ${id.author}, ${mediaItemId}, 'review_reply',
        ${JSON.stringify({ reviewId, replyId: await replyBy('marta') })}::text::jsonb, ${at}::timestamptz at time zone 'UTC')`;
    return newsId;
  }

  async function replyBy(name: Name): Promise<string> {
    const newReplyId = randomUUID();
    await client`insert into review_replies (id, review_id, user_id, content)
      values (${newReplyId}, ${reviewId}, ${id[name]}, 'text')`;
    return newReplyId;
  }

  const inbox = async (): Promise<NotificationWithMedia[]> => {
    const { data, total } = await notifications.listWithMedia(id.author, 20, 0);
    expect(total).toBe(data.length);
    return data;
  };
  const unread = async () => (await notifications.getUnreadSummary(id.author)).unreadCount;

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 4 });
    const db = drizzle(client, { schema });
    reactions = new DrizzleReviewReactionRepository(db, new ReviewReactorsQuery(db));
    const repository = new DrizzleUserNotificationRepository(db, new NotificationsFeedQuery(db));
    notifier = new ReviewReactionNotifier(new ReviewReactionContextQuery(db), repository);
    notifications = new NotificationsService(repository, {
      findFollowedPeople: async () => new Map(),
    } as unknown as IPersonWorkNotificationRepository);

    for (const name of names) {
      await client`insert into users (id, email, username, is_profile_public)
        values (${id[name]}, ${`${name}${tag}@example.test`}, ${username(name)}, ${name !== 'hidden'})`;
    }
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${820_000_000 + Math.floor(Math.random() * 1_000_000)}, 'Reacted', ${`reacted-${tag}`})`;
  });

  beforeEach(async () => {
    await client`insert into reviews (id, user_id, media_item_id, content, rating)
      values (${reviewId}, ${id.author}, ${mediaItemId}, 'review', 80)`;
    await client`insert into review_replies (id, review_id, user_id, content, has_spoiler)
      values (${replyId}, ${reviewId}, ${id.author}, 'my own reply', true)`;
  });

  afterEach(async () => {
    await client`delete from user_notifications where user_id = ${id.author}`;
    await client`delete from reviews where id = ${reviewId}`;
    await client`update users set notify_reactions = true where id = ${id.author}`;
  });

  afterAll(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id in ${client(Object.values(id))}`;
    await client.end();
  });

  it('shows one row for a review with the newest person first and the top emojis', async () => {
    await react('oleh', review, 'fire', 30);
    await react('marta', review, 'fire', 20);
    await react('sofiia', review, 'heart', 10);

    const [item, ...rest] = await inbox();

    expect(rest).toEqual([]);
    expect(await unread()).toBe(1);
    expect(item).toMatchObject({ trigger: 'review_reaction', isRead: false });
    expect(item.reaction).toEqual({
      reviewId,
      replyId: null,
      actor: { username: username('sofiia'), avatarUrl: null, anonymous: false },
      othersCount: 2,
      reactions: ['fire', 'heart'],
      excerpt: null,
      threadMuted: false,
    });
  });

  it('keeps a review and a reply in separate rows, with the start of the reply', async () => {
    await react('oleh', review, 'fire', 30);
    await react('oleh', reply, 'laugh', 10);

    const items = await inbox();

    expect(items.map((item) => item.reaction?.replyId)).toEqual([replyId, null]);
    expect(items[0].reaction).toMatchObject({ reactions: ['laugh'], excerpt: 'my own reply' });
    expect(await unread()).toBe(2);
  });

  it('makes one row and loses nobody when people react at once', async () => {
    await Promise.all([
      react('oleh', review, 'fire'),
      react('marta', review, 'heart'),
      react('sofiia', review, 'wow'),
      react('oleh', review, 'sad'),
    ]);

    const items = await inbox();

    expect(items).toHaveLength(1);
    expect(items[0].reaction?.othersCount).toBe(2);
  });

  it('updates an unread row in place while the bell still learns about the new person', async () => {
    await react('oleh', review, 'fire', 30);
    const news = await otherNews(20);
    const [, before] = await inbox();
    const bellBefore = await notifications.getUnreadSummary(id.author);

    await react('marta', review, 'heart', 10);
    const [first, after] = await inbox();
    const bellAfter = await notifications.getUnreadSummary(id.author);

    expect(first.id).toBe(news);
    expect(after.id).toBe(before.id);
    expect(after.createdAt).toEqual(before.createdAt);
    expect(after.reaction).toMatchObject({
      actor: { username: username('marta') },
      othersCount: 1,
    });
    expect(bellAfter.unreadCount).toBe(bellBefore.unreadCount);
    expect(bellAfter.latestUnreadAt?.getTime()).toBeGreaterThan(
      bellBefore.latestUnreadAt?.getTime() ?? Infinity,
    );
    expect((await notifications.listWithMedia(id.author)).latestUnreadAt).toEqual(
      bellAfter.latestUnreadAt,
    );
  });

  it('becomes new again only for a new person, and then names only them', async () => {
    await react('oleh', review, 'fire', 30);
    await react('marta', review, 'fire', 25);
    const [item] = await inbox();
    await expect(notifications.markAsRead(item.id, id.author)).resolves.toBe(true);
    expect(await unread()).toBe(0);

    await reactions.remove(review, id.oleh, 'fire');
    await expect(react('oleh', review, 'wow')).resolves.toBe(0);
    await expect(react('marta', review, 'laugh')).resolves.toBe(0);
    expect(await unread()).toBe(0);
    expect((await inbox())[0].reaction?.othersCount).toBe(1);

    await expect(react('sofiia', review, 'think', 5)).resolves.toBe(1);
    const [again] = await inbox();
    expect(again).toMatchObject({ id: item.id, isRead: false });
    expect(again.reaction).toMatchObject({
      actor: { username: username('sofiia') },
      othersCount: 0,
      reactions: ['think'],
    });
  });

  it('follows changed and removed reactions, down to no row at all', async () => {
    await react('oleh', review, 'fire', 30);
    await react('marta', review, 'heart', 20);
    await reactions.add(review, id.marta, 'wow');
    await reactions.remove(review, id.marta, 'heart');
    expect((await inbox())[0].reaction).toMatchObject({ reactions: ['wow', 'fire'] });

    await reactions.remove(review, id.marta, 'wow');
    expect((await inbox())[0].reaction).toMatchObject({
      actor: { username: username('oleh') },
      othersCount: 0,
    });

    await reactions.remove(review, id.oleh, 'fire');
    expect(await inbox()).toEqual([]);
    expect(await unread()).toBe(0);
  });

  it('brings back an unread person who removed the reaction and returned', async () => {
    await react('oleh', review, 'fire', 30);
    await reactions.remove(review, id.oleh, 'fire');
    expect(await unread()).toBe(0);

    await expect(react('oleh', review, 'fire')).resolves.toBe(0);

    expect(await unread()).toBe(1);
    expect(await inbox()).toHaveLength(1);
  });

  it('marks the row read even when its first person has just removed the reaction', async () => {
    await react('oleh', review, 'fire', 30);
    await react('marta', review, 'heart', 20);
    const [item] = await inbox();
    await reactions.remove(review, id.oleh, 'fire');

    await notifications.markAsRead(item.id, id.author);

    expect(await unread()).toBe(0);
  });

  it('leaves the reply and the thread unread when the review row is read', async () => {
    await react('oleh', review, 'fire', 30);
    await react('oleh', reply, 'fire', 20);
    await otherNews(10);
    const reviewRow = (await inbox()).find((item) => item.reaction && !item.reaction.replyId);

    await notifications.markAsRead(reviewRow?.id ?? '', id.author);

    expect(await unread()).toBe(2);
  });

  it('hides who a private person is', async () => {
    await react('hidden', review, 'fire');

    const [item] = await inbox();

    expect(item.reaction?.actor).toEqual({ username: null, avatarUrl: null, anonymous: true });
  });

  it('creates nothing for a muted thread and marks the old row', async () => {
    await react('oleh', review, 'fire');
    await client`insert into review_thread_mutes (user_id, review_id) values (${id.author}, ${reviewId})`;

    await expect(react('marta', review, 'fire')).resolves.toBe(0);
    await expect(react('marta', reply, 'fire')).resolves.toBe(0);

    const items = await inbox();
    expect(items).toHaveLength(1);
    expect(items[0].reaction).toMatchObject({ threadMuted: true, othersCount: 0 });
  });

  it('creates nothing while reactions are turned off, and keeps old rows', async () => {
    await react('oleh', review, 'fire');
    await client`update users set notify_reactions = false where id = ${id.author}`;

    await expect(react('marta', review, 'fire')).resolves.toBe(0);
    expect(await inbox()).toHaveLength(1);
  });

  it('creates nothing for your own reaction', async () => {
    await expect(notifier.notifyReaction(review, id.author)).resolves.toBe(0);
  });

  it('drops the row of a deleted reply, and all rows with the review', async () => {
    await react('oleh', review, 'fire');
    await react('oleh', reply, 'fire');

    await client`update review_replies set is_deleted = true where id = ${replyId}`;
    expect((await inbox()).map((item) => item.reaction?.replyId)).toEqual([null]);
    await expect(notifier.notifyReaction(reply, id.marta)).resolves.toBe(0);

    await client`update reviews set is_deleted = true where id = ${reviewId}`;
    expect(await inbox()).toEqual([]);
    await expect(notifier.notifyReaction(review, id.marta)).resolves.toBe(0);
  });
});
