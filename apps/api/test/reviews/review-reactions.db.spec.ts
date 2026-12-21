import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import {
  replyTarget,
  reviewTarget,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import { ReviewReactorsQuery } from '@/modules/reviews/infrastructure/queries/review-reactors.query';
import { DrizzleReviewReactionRepository } from '@/modules/reviews/infrastructure/repositories/drizzle-review-reaction.repository';
import { DrizzleReviewReplyRepository } from '@/modules/reviews/infrastructure/repositories/drizzle-review-reply.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

if (!DATABASE_URL && process.env.CI) {
  it('has a database to check, because CI runs these checks', () => {
    throw new Error('REVIEWS_DATABASE_URL is not set in CI');
  });
}

describeWithDatabase('review reactions on a migrated database', () => {
  let client: postgres.Sql;
  let repo: DrizzleReviewReactionRepository;
  let replies: DrizzleReviewReplyRepository;
  const users = Array.from({ length: 4 }, () => randomUUID());
  const [author, ...reactors] = users;
  const mediaItemId = randomUUID();
  const reviewId = randomUUID();
  const deletedReviewId = randomUUID();
  const replyId = randomUUID();
  const sameMoment = '2026-12-13 10:00:00.123456+00';

  beforeAll(async () => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    const db = drizzle(client, { schema });
    repo = new DrizzleReviewReactionRepository(db, new ReviewReactorsQuery(db));
    replies = new DrizzleReviewReplyRepository(db);

    for (const [index, id] of users.entries()) {
      await client`insert into users (id, email, username, is_profile_public)
        values (${id}, ${`${id}@example.test`}, ${`r${id.slice(0, 18)}`}, ${index !== 3})`;
    }
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'show', ${900_000_000 + Math.floor(Math.random() * 1_000_000)}, 'Reactions', ${`reactions-${mediaItemId}`})`;
    await client`insert into reviews (id, user_id, media_item_id, content, rating)
      values (${reviewId}, ${author}, ${mediaItemId}, 'text', 80)`;
    await client`insert into reviews (id, user_id, media_item_id, content, rating, is_deleted)
      values (${deletedReviewId}, ${reactors[0]}, ${mediaItemId}, 'gone', 60, true)`;
    await client`insert into review_replies (id, review_id, user_id, content)
      values (${replyId}, ${reviewId}, ${reactors[0]}, 'reply')`;
  });

  afterAll(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id in ${client(users)}`;
    await client.end();
  });

  it('pages people with the same reaction time exactly once, newest user id first', async () => {
    for (const userId of reactors) {
      await client`insert into review_reactions (review_id, user_id, reaction, created_at)
        values (${reviewId}, ${userId}, 'heart', ${sameMoment})`;
    }

    const seen: string[] = [];
    let cursor;
    do {
      const page = await repo.listReactors(reviewTarget(reviewId), { limit: 1, cursor });
      seen.push(...page.data.map((reactor) => reactor.user.id));
      expect(page.hiddenCount).toBe(1);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);

    const listed = reactors.filter((_, index) => index !== 2);
    expect(seen).toEqual([...listed].sort().reverse());
  });

  it('returns reacted_at from the raw query as a valid Date on postgres-js', async () => {
    const page = await repo.listReactors(reviewTarget(reviewId), { limit: 5 });

    for (const reactor of page.data) {
      expect(reactor.reactedAt).toBeInstanceOf(Date);
      expect(reactor.reactedAt.toISOString()).toBe('2026-12-13T10:00:00.123Z');
    }
  });

  it('counts each person once and keeps adds idempotent', async () => {
    await repo.add(reviewTarget(reviewId), reactors[0], 'fire');
    const again = await repo.add(reviewTarget(reviewId), reactors[0], 'fire');

    expect(again.counts.fire).toBe(1);
    expect(again.reactorsCount).toBe(3);
  });

  it('removes a reaction that was never added without changing anything', async () => {
    const summary = await repo.remove(reviewTarget(reviewId), reactors[1], 'sad');

    expect(summary.counts.sad).toBe(0);
    expect(summary.reactorsCount).toBe(3);
  });

  it('refuses to lock a soft-deleted review', async () => {
    await expect(repo.add(reviewTarget(deletedReviewId), author, 'heart')).rejects.toMatchObject({
      code: 'REVIEW_NOT_FOUND',
    });
  });

  it('keeps reply reactions separate from review reactions', async () => {
    const summary = await repo.add(replyTarget(replyId), author, 'laugh');
    const mine = await repo.mineFor('reply', author, [replyId]);

    expect(summary).toEqual({
      counts: { heart: 0, laugh: 1, wow: 0, sad: 0, fire: 0, think: 0 },
      reactorsCount: 1,
    });
    expect(mine.get(replyId)).toEqual(['laugh']);
  });

  it('lists a deleted reply only while one of its replies is live', async () => {
    const threadId = randomUUID();
    const rootId = randomUUID();
    const childId = randomUUID();
    const lonelyId = randomUUID();
    await client`insert into reviews (id, user_id, media_item_id, content, rating)
      values (${threadId}, ${reactors[1]}, ${mediaItemId}, 'thread', 70)`;
    await client`insert into review_replies (id, review_id, user_id, content, is_deleted, created_at)
      values (${rootId}, ${threadId}, ${reactors[0]}, 'root', true, now() - interval '2 minutes'),
             (${lonelyId}, ${threadId}, ${reactors[2]}, 'lonely', true, now() - interval '1 minute')`;
    await client`insert into review_replies (id, review_id, user_id, parent_reply_id, content)
      values (${childId}, ${threadId}, ${author}, ${rootId}, 'child')`;

    const listed = await replies.findByReview(threadId);
    expect(listed.map((reply) => [reply.id, reply.isDeleted])).toEqual([
      [rootId, true],
      [childId, false],
    ]);

    await replies.softDelete(childId);

    await expect(replies.findByReview(threadId)).resolves.toEqual([]);
  });
});
