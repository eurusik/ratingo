import { randomUUID } from 'node:crypto';

import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

import { AuthModule } from '../../src/modules/auth/auth.module';
import { OAUTH_ACCOUNTS_REPOSITORY } from '../../src/modules/auth/domain/repositories/oauth-accounts.repository.interface';
import { REFRESH_TOKENS_REPOSITORY } from '../../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import { REVIEW_REACTION_REPOSITORY } from '../../src/modules/reviews/domain/repositories/review-reaction.repository.interface';
import { REVIEW_REPLY_REPOSITORY } from '../../src/modules/reviews/domain/repositories/review-reply.repository.interface';
import { REVIEW_REPOSITORY } from '../../src/modules/reviews/domain/repositories/review.repository.interface';
import { REVIEW_THREAD_MUTE_REPOSITORY } from '../../src/modules/reviews/domain/repositories/review-thread-mute.repository.interface';
import type { ReviewReplyWithAuthor } from '../../src/modules/reviews/domain/entities/review-reply.entity';
import type { ReviewWithAuthor } from '../../src/modules/reviews/domain/entities/review.entity';
import { ReviewsModule } from '../../src/modules/reviews/reviews.module';
import { UserReviewsController } from '../../src/modules/reviews/presentation/controllers/user-reviews.controller';
import { REACTION_THROTTLE } from '../../src/modules/reviews/domain/constants/review.constants';
import { MEDIA_PROGRESS_READER } from '../../src/modules/user-media/public';
import { USER_MEDIA_STATE_REPOSITORY } from '../../src/modules/user-media/domain/repositories/user-media-state.repository.interface';
import { USERS_REPOSITORY } from '../../src/modules/users/domain/repositories/users.repository.interface';
import { OBJECT_STORAGE_SERVICE } from '../../src/modules/users/domain/services/object-storage.service.interface';
import { UsersModule } from '../../src/modules/users/users.module';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';
import { InMemoryOAuthAccountsRepository } from '../support/in-memory-oauth-accounts.repository';
import {
  InMemoryRefreshTokensRepository,
  InMemoryUserMediaRepository,
  InMemoryUsersRepository,
} from '../users/_fakes';

import {
  fakeProgressReader,
  inMemoryReactionRepository,
  inMemoryReplyRepository,
  inMemoryReviewRepository,
  inMemoryThreadMuteRepository,
  reviewsStore,
} from './_fakes';

const at = new Date('2026-12-13T10:00:00.000Z');
let sequence = 0;

describe('Review reactions e2e', () => {
  let app: INestApplication;
  let usersRepo: InMemoryUsersRepository;

  const http = () => request(app.getHttpServer());

  async function signUp(): Promise<{ id: string; token: string; username: string }> {
    sequence += 1;
    const email = `reactor${Date.now()}${sequence}@example.com`;
    const username = `reactor${Date.now()}${sequence}`;
    const password = 'S3curePassw0rd';
    await http().post('/api/auth/register').send({ email, username, password }).expect(201);
    const login = await http().post('/api/auth/login').send({ email, password }).expect(200);
    const user = await usersRepo.findByEmail(email);
    return { id: user!.id, token: login.body.data.accessToken, username };
  }

  function seedReview(authorId: string, overrides: Partial<ReviewWithAuthor> = {}): string {
    const id = randomUUID();
    reviewsStore.reviews.set(id, {
      id,
      userId: authorId,
      mediaItemId: 'media-1',
      content: 'Season two is great',
      rating: 80,
      hasSpoiler: false,
      isDeleted: false,
      repliesCount: 0,
      reactorsCount: 0,
      authorProgress: { season: 2, episode: 3, finished: false },
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
      author: {
        id: authorId,
        username: 'author',
        avatarUrl: null,
        showRatings: true,
        isProfilePublic: true,
        showWatchHistory: true,
      },
      ...overrides,
    });
    return id;
  }

  function seedReply(
    reviewId: string,
    authorId: string,
    overrides: Partial<ReviewReplyWithAuthor> = {},
  ): string {
    const id = randomUUID();
    reviewsStore.replies.set(id, {
      id,
      reviewId,
      userId: authorId,
      parentReplyId: null,
      replyToUsername: null,
      replyToIsPublic: false,
      content: 'reply',
      hasSpoiler: false,
      isDeleted: false,
      reactorsCount: 0,
      authorProgress: { season: null, episode: null, finished: false },
      createdAt: at,
      updatedAt: at,
      author: {
        id: authorId,
        username: 'replier',
        avatarUrl: null,
        isProfilePublic: true,
        showWatchHistory: true,
      },
      ...overrides,
    });
    return id;
  }

  const put = (path: string, token: string) =>
    http().put(path).set('Authorization', `Bearer ${token}`);
  const del = (path: string, token: string) =>
    http().delete(path).set('Authorization', `Bearer ${token}`);
  const get = (path: string, token?: string) => {
    const req = http().get(path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  beforeAll(async () => {
    const moduleFixture = await createE2eTestingModule({
      imports: [AuthModule, UsersModule, ReviewsModule],
    })
      .overrideProvider(USERS_REPOSITORY)
      .useClass(InMemoryUsersRepository)
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useClass(InMemoryRefreshTokensRepository)
      .overrideProvider(USER_MEDIA_STATE_REPOSITORY)
      .useClass(InMemoryUserMediaRepository)
      .overrideProvider(OAUTH_ACCOUNTS_REPOSITORY)
      .useClass(InMemoryOAuthAccountsRepository)
      .overrideProvider(OBJECT_STORAGE_SERVICE)
      .useValue({})
      .overrideProvider(REVIEW_REPOSITORY)
      .useValue(inMemoryReviewRepository)
      .overrideProvider(REVIEW_REPLY_REPOSITORY)
      .useValue(inMemoryReplyRepository)
      .overrideProvider(REVIEW_REACTION_REPOSITORY)
      .useValue(inMemoryReactionRepository)
      .overrideProvider(REVIEW_THREAD_MUTE_REPOSITORY)
      .useValue(inMemoryThreadMuteRepository)
      .overrideProvider(MEDIA_PROGRESS_READER)
      .useValue(fakeProgressReader)
      .compile();

    app = await createE2eApp(moduleFixture);
    usersRepo = app.get(USERS_REPOSITORY) as unknown as InMemoryUsersRepository;
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    reviewsStore.clear();
  });

  it('adds and removes reactions idempotently', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    const path = `/api/me/reviews/${reviewId}/reaction`;

    await put(path, viewer.token).send({ reaction: 'fire' }).expect(200);
    const again = await put(path, viewer.token).send({ reaction: 'fire' }).expect(200);
    expect(again.body.data).toEqual({
      reactions: { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 1, think: 0 },
      reactorsCount: 1,
      myReactions: ['fire'],
    });

    await del(`${path}?reaction=fire`, viewer.token).expect(200);
    const removedTwice = await del(`${path}?reaction=fire`, viewer.token).expect(200);
    expect(removedTwice.body.data).toMatchObject({ reactorsCount: 0, myReactions: [] });
  });

  it('refuses reactions on your own review and reply', async () => {
    const author = await signUp();
    const reviewId = seedReview(author.id);
    const replyId = seedReply(reviewId, author.id);

    await put(`/api/me/reviews/${reviewId}/reaction`, author.token)
      .send({ reaction: 'heart' })
      .expect(403);
    await put(`/api/me/reviews/replies/${replyId}/reaction`, author.token)
      .send({ reaction: 'heart' })
      .expect(403);
  });

  it('answers 404 for a deleted review and for a reply under a deleted review', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const deletedReviewId = seedReview(author.id, { isDeleted: true });
    const orphanReplyId = seedReply(deletedReviewId, author.id);

    const review = await put(`/api/me/reviews/${deletedReviewId}/reaction`, viewer.token)
      .send({ reaction: 'heart' })
      .expect(404);
    expect(review.body.error.code).toBe('REVIEW_NOT_FOUND');

    const reply = await put(`/api/me/reviews/replies/${orphanReplyId}/reaction`, viewer.token)
      .send({ reaction: 'heart' })
      .expect(404);
    expect(reply.body.error.code).toBe('REPLY_NOT_FOUND');

    await get(`/api/reviews/replies/${orphanReplyId}/reactions`).expect(404);
  });

  it('fills myReactions only for the signed-in viewer', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    await put(`/api/me/reviews/${reviewId}/reaction`, viewer.token)
      .send({ reaction: 'laugh' })
      .expect(200);

    const single = await get(`/api/reviews/${reviewId}`, viewer.token).expect(200);
    expect(single.body.data.myReactions).toEqual(['laugh']);
    const guest = await get(`/api/reviews/${reviewId}`).expect(200);
    expect(guest.body.data.myReactions).toEqual([]);
    expect(guest.body.data.reactions.laugh).toBe(1);
  });

  it('counts a private reactor without listing them', async () => {
    const author = await signUp();
    const open = await signUp();
    const hidden = await signUp();
    const reviewId = seedReview(author.id);
    reviewsStore.privateUsers.add(hidden.id);

    for (const reactor of [open, hidden]) {
      await put(`/api/me/reviews/${reviewId}/reaction`, reactor.token)
        .send({ reaction: 'heart' })
        .expect(200);
    }

    const page = await get(`/api/reviews/${reviewId}/reactions?reaction=heart`).expect(200);
    expect(page.body.data.hiddenCount).toBe(1);
    expect(page.body.data.data.map((r: { user: { id: string } }) => r.user.id)).toEqual([open.id]);
  });

  it('rejects an unknown reaction, sort and cursor with 400', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);

    await put(`/api/me/reviews/${reviewId}/reaction`, viewer.token)
      .send({ reaction: 'dislike' })
      .expect(400);
    await del(`/api/me/reviews/${reviewId}/reaction?reaction=thumbs`, viewer.token).expect(400);
    await get(`/api/reviews/${reviewId}/replies?sort=newest`).expect(400);
    await get(`/api/reviews/${reviewId}/reactions?cursor=zzz`).expect(400);
  });

  it('routes reply reactors and review replies to different handlers', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    const replyId = seedReply(reviewId, author.id);
    await put(`/api/me/reviews/replies/${replyId}/reaction`, viewer.token)
      .send({ reaction: 'wow' })
      .expect(200);

    const reactors = await get(`/api/reviews/replies/${replyId}/reactions`).expect(200);
    expect(reactors.body.data.counts.wow).toBe(1);

    const replies = await get(`/api/reviews/${reviewId}/replies`, viewer.token).expect(200);
    expect(replies.body.data).toHaveLength(1);
    expect(replies.body.data[0]).toMatchObject({ id: replyId, myReactions: ['wow'] });
  });

  it('routes the person card apart from the public profile', async () => {
    const someone = await signUp();

    const card = await get(`/api/users/${randomUUID()}/card`).expect(404);
    expect(card.body.error.code).toBe('RESOURCE_NOT_FOUND');
    await get(`/api/users/not-a-uuid/card`).expect(400);

    const profile = await get(`/api/users/${someone.username}`).expect(200);
    expect(profile.body.data.username).toBe(someone.username);
  });

  it('asks for a token before any reaction change', async () => {
    const author = await signUp();
    const reviewId = seedReview(author.id);

    await http()
      .put(`/api/me/reviews/${reviewId}/reaction`)
      .send({ reaction: 'heart' })
      .expect(401);
    await http().delete(`/api/me/reviews/${reviewId}/reaction?reaction=heart`).expect(401);
  });

  it('needs the reaction kind to remove one', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);

    await del(`/api/me/reviews/${reviewId}/reaction`, viewer.token).expect(400);
  });

  it('answers 404 for a soft-deleted reply as the target', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    const replyId = seedReply(reviewId, author.id, { isDeleted: true });

    const res = await put(`/api/me/reviews/replies/${replyId}/reaction`, viewer.token)
      .send({ reaction: 'heart' })
      .expect(404);
    expect(res.body.error.code).toBe('REPLY_NOT_FOUND');
  });

  it('answers 404 for who reacted to a deleted or unknown review', async () => {
    const author = await signUp();
    const deletedReviewId = seedReview(author.id, { isDeleted: true });

    await get(`/api/reviews/${deletedReviewId}/reactions`).expect(404);
    await get(`/api/reviews/${randomUUID()}/reactions`).expect(404);
  });

  it('validates the reaction filter and page size of who reacted', async () => {
    const author = await signUp();
    const reviewId = seedReview(author.id);

    await get(`/api/reviews/${reviewId}/reactions?reaction=dislike`).expect(400);
    await get(`/api/reviews/${reviewId}/reactions?limit=51`).expect(400);
    await get(`/api/reviews/${reviewId}/reactions?limit=50`).expect(200);
  });

  it('keeps the deprecated vote routes working through hearts', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    const vote = (voteType: string) =>
      http()
        .post(`/api/me/reviews/${reviewId}/vote`)
        .set('Authorization', `Bearer ${viewer.token}`)
        .send({ voteType });

    const liked = await vote('like').expect(201);
    expect(liked.body.data).toEqual({ action: 'added', currentVote: 'like' });

    const disliked = await vote('dislike').expect(201);
    expect(disliked.body.data).toEqual({ action: 'unchanged', currentVote: 'like' });

    const review = await get(`/api/reviews/${reviewId}`, viewer.token).expect(200);
    expect(review.body.data).toMatchObject({
      likesCount: 1,
      dislikesCount: 0,
      currentUserVote: 'like',
      myReactions: ['heart'],
    });

    const removed = await del(`/api/me/reviews/${reviewId}/vote`, viewer.token).expect(200);
    expect(removed.body.data).toEqual({ action: 'removed', currentVote: null });
  });

  it('gives every reaction mutation its own strict throttle limit', () => {
    const handlers = [
      'reactToReview',
      'unreactToReview',
      'reactToReply',
      'unreactToReply',
    ] as const;
    for (const name of handlers) {
      const handler = UserReviewsController.prototype[name];
      expect(Reflect.getMetadata('THROTTLER:LIMITstrict', handler)).toBe(REACTION_THROTTLE.limit);
      expect(Reflect.getMetadata('THROTTLER:TTLstrict', handler)).toBe(REACTION_THROTTLE.ttl);
    }
  });

  it('mutes and unmutes a thread for the viewer only', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    const path = `/api/me/reviews/${reviewId}/mute`;

    const muted = await put(path, viewer.token).expect(200);
    expect(muted.body.data).toEqual({ threadMuted: true });
    await put(path, viewer.token).expect(200);

    const asViewer = await get(`/api/reviews/${reviewId}`, viewer.token).expect(200);
    expect(asViewer.body.data.threadMuted).toBe(true);
    const asAuthor = await get(`/api/reviews/${reviewId}`, author.token).expect(200);
    expect(asAuthor.body.data.threadMuted).toBe(false);
    const asGuest = await get(`/api/reviews/${reviewId}`).expect(200);
    expect(asGuest.body.data.threadMuted).toBe(false);

    const unmuted = await del(path, viewer.token).expect(200);
    expect(unmuted.body.data).toEqual({ threadMuted: false });
    const after = await get(`/api/reviews/${reviewId}`, viewer.token).expect(200);
    expect(after.body.data.threadMuted).toBe(false);
  });

  it('refuses to mute a deleted review and asks guests to sign in', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const deletedReviewId = seedReview(author.id, { isDeleted: true });

    await put(`/api/me/reviews/${deletedReviewId}/mute`, viewer.token).expect(404);
    await http()
      .put(`/api/me/reviews/${seedReview(author.id)}/mute`)
      .expect(401);
  });

  it('refuses a reply or a review of only whitespace', async () => {
    const author = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);

    await http()
      .post(`/api/me/reviews/${reviewId}/replies`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ content: '   ' })
      .expect(400);
    await http()
      .post('/api/me/reviews')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ mediaItemId: randomUUID(), content: ' \n ', rating: 80 })
      .expect(400);
  });

  it('keeps a deleted reply as a tombstone while it has live replies', async () => {
    const author = await signUp();
    const rootAuthor = await signUp();
    const childAuthor = await signUp();
    const viewer = await signUp();
    const reviewId = seedReview(author.id);
    const rootId = seedReply(reviewId, rootAuthor.id, { content: 'secret root text' });
    const childId = seedReply(reviewId, childAuthor.id, {
      parentReplyId: rootId,
      createdAt: new Date(at.getTime() + 60_000),
    });
    await put(`/api/me/reviews/replies/${rootId}/reaction`, viewer.token)
      .send({ reaction: 'heart' })
      .expect(200);

    await del(`/api/me/reviews/replies/${rootId}`, rootAuthor.token).expect(204);

    const withTombstone = await get(`/api/reviews/${reviewId}/replies`, viewer.token).expect(200);
    const [tombstone, child] = withTombstone.body.data;
    expect(withTombstone.body.data).toHaveLength(2);
    expect(tombstone).toMatchObject({
      id: rootId,
      isDeleted: true,
      content: null,
      author: null,
      authorProgress: null,
      spoiler: null,
      reactorsCount: 0,
      myReactions: [],
    });
    expect(JSON.stringify(tombstone)).not.toContain('secret root text');
    expect(child).toMatchObject({ id: childId, parentReplyId: rootId, isDeleted: false });

    await put(`/api/me/reviews/replies/${rootId}/reaction`, viewer.token)
      .send({ reaction: 'fire' })
      .expect(404);
    await http()
      .post(`/api/me/reviews/${reviewId}/replies`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ content: 'answer to a deleted reply', parentReplyId: rootId })
      .expect(404);

    await del(`/api/me/reviews/replies/${childId}`, childAuthor.token).expect(204);

    const empty = await get(`/api/reviews/${reviewId}/replies`, viewer.token).expect(200);
    expect(empty.body.data).toEqual([]);
  });
});
