import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';

import { MediaType } from '../../src/common/enums/media-type.enum';
import fixesConfig from '../../src/config/fixes.config';
import { AuthModule } from '../../src/modules/auth/auth.module';
import { REFRESH_TOKENS_REPOSITORY } from '../../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import { FixField } from '../../src/modules/fixes/domain/constants/fix.constants';
import { RevisionOrigin } from '../../src/modules/fixes/domain/constants/override.constants';
import type { RevisionRecord } from '../../src/modules/fixes/domain/entities/revision-record.entity';
import { TITLE_IMAGES_PORT } from '../../src/modules/fixes/domain/ports/title-images.port';
import { FIX_REPOSITORY } from '../../src/modules/fixes/domain/repositories/fix.repository.interface';
import { IMAGE_REPOSITORY } from '../../src/modules/fixes/domain/repositories/image.repository.interface';
import { REVISION_LOG_REPOSITORY } from '../../src/modules/fixes/domain/repositories/revision-log.repository.interface';
import { TITLE_REPOSITORY } from '../../src/modules/fixes/domain/repositories/title.repository.interface';
import { TEAM_REPOSITORY } from '../../src/modules/fixes/domain/repositories/team.repository.interface';
import { CATALOG_LANGUAGES_PORT } from '../../src/modules/catalog-policy/public';
import { TITLE_STILLS_PORT } from '../../src/modules/fixes/domain/ports/title-stills.port';
import { VIDEO_LOOKUP_PORT } from '../../src/modules/fixes/domain/ports/video-lookup.port';
import { STILL_REPOSITORY } from '../../src/modules/fixes/domain/repositories/still.repository.interface';
import { TRAILER_REPOSITORY } from '../../src/modules/fixes/domain/repositories/trailer.repository.interface';
import { FixesModule } from '../../src/modules/fixes/fixes.module';
import { MODERATION_ROLES_PORT, ModerationRole } from '../../src/modules/shared/moderation-roles';
import { WEB_PAGE_CACHE_PORT } from '../../src/modules/shared/web-page-cache';
import { USER_NOTIFICATION_REPOSITORY } from '../../src/modules/user-actions/domain/repositories/user-notification.repository.interface';
import { USERS_REPOSITORY } from '../../src/modules/users/domain/repositories/users.repository.interface';
import { UsersModule } from '../../src/modules/users/users.module';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from '../users/_fakes';

const BASE = '/api/moderation';
const MEDIA_ID = randomUUID();
const REVISION_ID = randomUUID();
const REFRESH_ID = 'refresh_show_1_1798718465000';
const EPISODE = { seasonNumber: 1, episodeNumber: 4 };
const ANCHOR = {
  originalTitle: 'Honeydew',
  titleIsUnique: true,
  airDay: '2026-01-04',
  seasonSize: 8,
};
const TITLE = { type: MediaType.SHOW, tmdbId: 1, slug: 'the-bear' };
const RECORD: RevisionRecord = {
  id: REVISION_ID,
  seq: 1,
  origin: RevisionOrigin.DIRECT,
  title: {
    id: MEDIA_ID,
    type: MediaType.SHOW,
    slug: 'the-bear',
    title: 'Ведмідь',
    posterPath: null,
  },
  field: FixField.EPISODE_TITLE,
  address: EPISODE,
  textBefore: 'Honeydew',
  pictureBefore: null,
  isBeforeOurs: false,
  textAfter: 'Диня',
  pictureAfter: null,
  isAfterOurs: true,
  trailer: null,
  still: null,
  actor: null,
  reason: null,
  isReverted: false,
  createdAt: new Date('2026-12-28T12:00:00Z'),
};
const FIX = {
  clientKey: randomUUID(),
  mediaItemId: MEDIA_ID,
  episode: { ...EPISODE, anchor: ANCHOR },
  changes: [{ field: FixField.EPISODE_TITLE, seen: 'Honeydew', value: 'Диня' }],
};

describe('Moderation e2e', () => {
  const fixes = { describePlace: jest.fn(), publishDirectly: jest.fn(), revert: jest.fn() };
  const log = { list: jest.fn(), findHistory: jest.fn() };
  const pages = { invalidateMediaPage: jest.fn() };
  const images = { findTitle: jest.fn(), findImage: jest.fn(), listUploads: jest.fn() };
  const imageSource = { listImages: jest.fn() };
  const trailers = { list: jest.fn(), find: jest.fn(), publish: jest.fn() };
  const videos = { findVideo: jest.fn() };
  const stills = { findEdits: jest.fn(), publish: jest.fn() };
  const storedStills = { listStills: jest.fn() };
  const languages = { listBlockedLanguages: jest.fn() };
  const roles = { findRole: jest.fn() };
  const team = {
    list: jest.fn(),
    searchCandidates: jest.fn(),
    listRoleEvents: jest.fn(),
    findAccount: jest.fn(),
    grantModerator: jest.fn(),
    revokeModerator: jest.fn(),
    markWelcomeSeen: jest.fn(),
  };
  const notifications = { create: jest.fn() };
  const titles = { findReady: jest.fn() };
  let app: INestApplication;
  let adminId: string;
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    const moduleFixture = await createE2eTestingModule(
      { imports: [AuthModule, UsersModule, FixesModule] },
      [fixesConfig],
    )
      .overrideProvider(USERS_REPOSITORY)
      .useClass(InMemoryUsersRepository)
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useClass(InMemoryRefreshTokensRepository)
      .overrideProvider(FIX_REPOSITORY)
      .useValue(fixes)
      .overrideProvider(REVISION_LOG_REPOSITORY)
      .useValue(log)
      .overrideProvider(IMAGE_REPOSITORY)
      .useValue(images)
      .overrideProvider(TITLE_REPOSITORY)
      .useValue(titles)
      .overrideProvider(TITLE_IMAGES_PORT)
      .useValue(imageSource)
      .overrideProvider(TRAILER_REPOSITORY)
      .useValue(trailers)
      .overrideProvider(STILL_REPOSITORY)
      .useValue(stills)
      .overrideProvider(TITLE_STILLS_PORT)
      .useValue(storedStills)
      .overrideProvider(VIDEO_LOOKUP_PORT)
      .useValue(videos)
      .overrideProvider(CATALOG_LANGUAGES_PORT)
      .useValue(languages)
      .overrideProvider(MODERATION_ROLES_PORT)
      .useValue(roles)
      .overrideProvider(TEAM_REPOSITORY)
      .useValue(team)
      .overrideProvider(USER_NOTIFICATION_REPOSITORY)
      .useValue(notifications)
      .overrideProvider(WEB_PAGE_CACHE_PORT)
      .useValue(pages)
      .compile();
    app = await createE2eApp(moduleFixture);
    userToken = await signUp('viewer');
    adminToken = await signUp('owner', 'admin');
  });

  beforeEach(() => {
    jest.resetAllMocks();
    pages.invalidateMediaPage.mockResolvedValue(undefined);
    roles.findRole.mockImplementation((id: string) =>
      Promise.resolve(id === adminId ? ModerationRole.ADMIN : null),
    );
  });

  afterAll(() => app.close());

  async function signUp(username: string, role?: 'admin'): Promise<string> {
    const email = `${username}@example.test`;
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email, username, password: 'S3curePassw0rd' })
      .expect(201);
    if (!role) return body.data.accessToken;
    const user = await app.get<InMemoryUsersRepository>(USERS_REPOSITORY).findByEmail(email);
    if (!user) throw new Error('The admin was not registered');
    Object.assign(user, { role });
    adminId = user.id;
    return app
      .get(JwtService)
      .signAsync(
        { sub: user.id, email, role },
        { secret: app.get(ConfigService).get<string>('auth.accessTokenSecret'), expiresIn: '15m' },
      );
  }

  const send = (method: 'get' | 'post' | 'delete', path: string, token = adminToken) =>
    request(app.getHttpServer())
      [method](`${BASE}/${path}`)
      .set(token ? { Authorization: `Bearer ${token}` } : {});

  describe('who gets in', () => {
    it.each<['get' | 'post', string]>([
      ['get', `fix-context?mediaItemId=${MEDIA_ID}`],
      ['get', `titles/${MEDIA_ID}/images?kind=poster`],
      ['post', `titles/${MEDIA_ID}/images?kind=poster`],
      ['get', `titles/${MEDIA_ID}/trailers`],
      ['post', `titles/${MEDIA_ID}/refresh`],
      ['get', `title-refreshes/${REFRESH_ID}`],
      ['post', 'trailer-lookups'],
      ['post', 'trailer-fixes'],
      ['get', `titles/${MEDIA_ID}/stills`],
      ['post', 'still-fixes'],
      ['post', 'direct-fixes'],
      ['get', 'revisions'],
      ['get', `revisions/${REVISION_ID}`],
      ['post', `revisions/${REVISION_ID}/revert`],
      ['get', 'team'],
      ['post', 'welcome/seen'],
    ])('keeps guests and viewers from %s %s', async (method, path) => {
      await send(method, path, '').expect(401);
      const { body } = await send(method, path, userToken).expect(403);
      expect(body.error.code).toBe('MODERATION_ACCESS_REQUIRED');
      expect(fixes.publishDirectly).not.toHaveBeenCalled();
      expect(log.list).not.toHaveBeenCalled();
      expect(imageSource.listImages).not.toHaveBeenCalled();
      expect(trailers.publish).not.toHaveBeenCalled();
      expect(stills.findEdits).not.toHaveBeenCalled();
      expect(videos.findVideo).not.toHaveBeenCalled();
      expect(titles.findReady).not.toHaveBeenCalled();
    });
  });

  describe('refreshing a title', () => {
    it('answers at once and tells how it is going by the id', async () => {
      titles.findReady.mockResolvedValue({ type: MediaType.SHOW, tmdbId: 1 });

      const { body } = await send('post', `titles/${MEDIA_ID}/refresh`).expect(202);

      expect(titles.findReady).toHaveBeenCalledWith(MEDIA_ID);
      expect(body.data).toEqual({
        refreshId: expect.stringMatching(/^refresh_show_1_\d{13}$/),
        status: 'running',
      });
      const answer = await send('get', `title-refreshes/${body.data.refreshId}`).expect(200);
      expect(answer.body.data).toEqual(body.data);
    });

    it('does not start for a title that is not on the site', async () => {
      titles.findReady.mockResolvedValue(null);

      const { body } = await send('post', `titles/${MEDIA_ID}/refresh`).expect(404);
      expect(body.error.code).toBe('MEDIA_NOT_FOUND');
      await send('post', 'titles/not-an-id/refresh').expect(400);
    });

    it('knows neither an old refresh nor a job of another kind', async () => {
      await send('get', `title-refreshes/${REFRESH_ID}`).expect(404);
      await send('get', 'title-refreshes/sync-show_1').expect(400);
    });
  });

  describe('a moderator', () => {
    beforeEach(() => {
      log.list.mockResolvedValue({ revisions: [], nextId: null });
    });

    it('gets in and out with the token issued before the role was changed', async () => {
      roles.findRole.mockResolvedValue(ModerationRole.MODERATOR);
      await send('get', 'revisions', userToken).expect(200);

      roles.findRole.mockResolvedValue(null);
      await send('get', 'revisions', userToken).expect(403);
    });

    it('does not get in with a token that still says admin', async () => {
      roles.findRole.mockResolvedValue(null);
      await send('get', 'revisions').expect(403);
      await send('post', 'team/moderators').send({ userId: MEDIA_ID }).expect(403);
      await send('delete', `team/moderators/${MEDIA_ID}`).expect(403);

      roles.findRole.mockResolvedValue(ModerationRole.MODERATOR);
      await send('get', 'revisions').expect(200);
      await send('post', 'team/moderators').send({ userId: MEDIA_ID }).expect(403);
      expect(team.grantModerator).not.toHaveBeenCalled();
      expect(team.revokeModerator).not.toHaveBeenCalled();
    });

    it('hides the welcome, also twice', async () => {
      roles.findRole.mockResolvedValue(ModerationRole.MODERATOR);
      await send('post', 'welcome/seen', userToken).expect(204);
      await send('post', 'welcome/seen', userToken).expect(204);
      expect(team.markWelcomeSeen).toHaveBeenCalledWith(expect.any(String), expect.any(Date));
    });

    it('sees who is in the team', async () => {
      roles.findRole.mockResolvedValue(ModerationRole.MODERATOR);
      team.list.mockResolvedValue([]);
      const { body } = await send('get', 'team', userToken).expect(200);
      expect(body.data).toEqual({ members: [] });
    });

    it.each<['get' | 'post' | 'delete', string]>([
      ['get', 'team/candidates?name=taras'],
      ['get', 'team/history'],
      ['post', 'team/moderators'],
      ['delete', `team/moderators/${MEDIA_ID}`],
    ])('cannot %s %s', async (method, path) => {
      roles.findRole.mockResolvedValue(ModerationRole.MODERATOR);
      await send(method, path, '').expect(401);
      await send(method, path, userToken).expect(403);
      expect(team.searchCandidates).not.toHaveBeenCalled();
      expect(team.grantModerator).not.toHaveBeenCalled();
      expect(team.revokeModerator).not.toHaveBeenCalled();
    });
  });

  describe('the team', () => {
    const PERSON_ID = randomUUID();
    const MEMBER = {
      id: PERSON_ID,
      username: 'taras_v',
      avatarUrl: null,
      isProfilePublic: true,
      role: ModerationRole.MODERATOR,
      changesCount: 0,
    };

    beforeEach(() => {
      team.list.mockResolvedValue([MEMBER]);
    });

    it('finds people by a part of the name', async () => {
      const person = {
        id: PERSON_ID,
        username: 'taras_v',
        avatarUrl: null,
        role: null,
        registeredAt: new Date('2026-03-03T10:00:00Z'),
        reviewsCount: 14,
      };
      team.searchCandidates.mockResolvedValue([person]);

      const { body } = await send('get', 'team/candidates?name=%20ta%20').expect(200);

      expect(team.searchCandidates).toHaveBeenCalledWith('ta', 10);
      expect(body.data).toEqual({
        people: [{ ...person, registeredAt: '2026-03-03T10:00:00.000Z' }],
      });
    });

    it.each(['', '?name=', '?name=t', '?name=%20t%20', `?name=${'t'.repeat(101)}`])(
      'does not search by %p',
      async (query) => {
        await send('get', `team/candidates${query}`).expect(400);
        expect(team.searchCandidates).not.toHaveBeenCalled();
      },
    );

    it('tells who gave and took the role', async () => {
      const event = {
        id: randomUUID(),
        action: 'granted',
        person: { username: 'taras_v' },
        actor: null,
        createdAt: new Date('2026-12-29T09:12:00Z'),
      };
      team.listRoleEvents.mockResolvedValue([event]);

      const { body } = await send('get', 'team/history').expect(200);

      expect(body.data).toEqual({ events: [{ ...event, createdAt: '2026-12-29T09:12:00.000Z' }] });
    });

    it('adds a moderator, tells them and answers with the team', async () => {
      team.findAccount.mockResolvedValue({ isAdmin: false });
      team.grantModerator.mockResolvedValue(true);

      const { body } = await send('post', 'team/moderators')
        .send({ userId: PERSON_ID })
        .expect(200);

      expect(team.grantModerator).toHaveBeenCalledWith({
        userId: PERSON_ID,
        grantedBy: adminId,
        now: expect.any(Date),
      });
      expect(notifications.create).toHaveBeenCalledWith({
        userId: PERSON_ID,
        mediaItemId: null,
        subscriptionId: null,
        trigger: 'moderation',
        payload: { moderationEvent: 'appointed' },
      });
      expect(body.data).toEqual({ members: [MEMBER] });
    });

    it('answers a repeated request the same way and does not notify again', async () => {
      team.findAccount.mockResolvedValue({ isAdmin: false });
      team.grantModerator.mockResolvedValue(false);

      await send('post', 'team/moderators').send({ userId: PERSON_ID }).expect(200);
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it('gives the role even when the notification fails', async () => {
      team.findAccount.mockResolvedValue({ isAdmin: false });
      team.grantModerator.mockResolvedValue(true);
      notifications.create.mockRejectedValue(new Error('no database'));

      await send('post', 'team/moderators').send({ userId: PERSON_ID }).expect(200);
    });

    it('refuses an unknown person, an admin and a name instead of an id', async () => {
      team.findAccount.mockResolvedValue(null);
      await send('post', 'team/moderators').send({ userId: PERSON_ID }).expect(404);
      team.findAccount.mockResolvedValue({ isAdmin: true });
      await send('post', 'team/moderators').send({ userId: PERSON_ID }).expect(409);
      await send('post', 'team/moderators').send({ userId: 'taras_v' }).expect(400);
      await send('post', 'team/moderators').send({ username: 'taras_v' }).expect(400);
      expect(team.grantModerator).not.toHaveBeenCalled();
    });

    it('takes the role away, also twice', async () => {
      team.revokeModerator.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      await send('delete', `team/moderators/${PERSON_ID}`).expect(204);
      await send('delete', `team/moderators/${PERSON_ID}`).expect(204);
      await send('delete', 'team/moderators/not-an-id').expect(400);
      expect(team.revokeModerator).toHaveBeenCalledTimes(2);
      expect(team.revokeModerator).toHaveBeenCalledWith(
        expect.objectContaining({ userId: PERSON_ID, revokedBy: adminId }),
      );
    });
  });

  describe('GET fix-context', () => {
    it('tells what can be changed and how long it may be', async () => {
      fixes.describePlace.mockResolvedValue({
        anchor: ANCHOR,
        texts: [
          {
            field: FixField.EPISODE_TITLE,
            text: 'Диня',
            sourceText: 'Honeydew',
            isOurs: true,
            changedBy: { username: 'owner', changedAt: RECORD.createdAt },
          },
        ],
        pictures: [],
        facts: [],
        usCertification: null,
        trailerCount: null,
      });

      const { body } = await send(
        'get',
        `fix-context?mediaItemId=${MEDIA_ID}&seasonNumber=1&episodeNumber=4`,
      ).expect(200);

      expect(fixes.describePlace).toHaveBeenCalledWith({ mediaItemId: MEDIA_ID, address: EPISODE });
      expect(body.data).toEqual({
        anchor: ANCHOR,
        texts: [
          {
            field: 'episode.title',
            text: 'Диня',
            sourceText: 'Honeydew',
            isOurs: true,
            canClear: true,
            maxLength: 150,
            changedBy: { username: 'owner', changedAt: '2026-12-28T12:00:00.000Z' },
          },
        ],
        pictures: [],
        facts: [],
        usCertification: null,
        trailerCount: null,
      });
    });

    it('shows pictures of a title in the sizes of their kind', async () => {
      const picture = { sourceText: null, isOurs: false, changedBy: null };
      fixes.describePlace.mockResolvedValue({
        anchor: null,
        texts: [],
        pictures: [
          { field: FixField.MEDIA_POSTER, text: null, ...picture },
          { field: FixField.MEDIA_BACKDROP, text: '/wide.jpg', ...picture },
        ],
        facts: [
          {
            field: FixField.MEDIA_RUNTIME,
            text: '166',
            sourceText: '120',
            isOurs: true,
            changedBy: null,
          },
        ],
        usCertification: 'PG-13',
        trailerCount: 2,
      });

      const { body } = await send('get', `fix-context?mediaItemId=${MEDIA_ID}`).expect(200);

      expect(body.data.trailerCount).toBe(2);
      expect(body.data.usCertification).toBe('PG-13');
      expect(body.data.facts).toEqual([
        {
          field: 'media.runtime',
          value: '166',
          sourceValue: '120',
          isOurs: true,
          changedBy: null,
        },
      ]);
      expect(body.data.pictures).toEqual([
        { field: 'media.posterPath', path: null, image: null, isOurs: false, changedBy: null },
        {
          field: 'media.backdropPath',
          path: '/wide.jpg',
          image: expect.objectContaining({ large: expect.stringMatching(/w1280\/wide\.jpg$/) }),
          isOurs: false,
          changedBy: null,
        },
      ]);
    });

    it.each([
      ['no title', ''],
      ['an episode without a season', `mediaItemId=${MEDIA_ID}&episodeNumber=4`],
      ['a season without an episode', `mediaItemId=${MEDIA_ID}&seasonNumber=1`],
      ['a negative number', `mediaItemId=${MEDIA_ID}&seasonNumber=-1&episodeNumber=4`],
    ])('refuses %s', async (_, query) => {
      await send('get', `fix-context?${query}`).expect(400);
      expect(fixes.describePlace).not.toHaveBeenCalled();
    });
  });

  describe('GET titles/:mediaItemId/images', () => {
    const SIZE = { width: 2000, height: 3000 };

    beforeEach(() => {
      images.findTitle.mockResolvedValue({
        type: MediaType.SHOW,
        tmdbId: 1,
        originalLanguage: 'en',
        shown: { poster: '/shown.jpg', backdrop: null },
        mobileBackdrop: '/phone.jpg',
      });
      images.listUploads.mockResolvedValue([]);
      languages.listBlockedLanguages.mockResolvedValue(['ru']);
    });

    it('lists what can be chosen', async () => {
      const size = { ...SIZE, rating: 5 };
      imageSource.listImages.mockResolvedValue({
        poster: [
          { path: '/en.jpg', language: 'en', ...size },
          { path: '/ru.jpg', language: 'ru', ...size },
          { path: '/uk.jpg', language: 'uk', ...size },
        ],
        backdrop: [],
      });
      const own = `p${'0a'.repeat(16)}.jpg`;
      images.listUploads.mockResolvedValue([{ path: `/own/${own}`, language: null, ...SIZE }]);

      const { body } = await send('get', `titles/${MEDIA_ID}/images?kind=poster`).expect(200);

      expect(body.data).toEqual({
        current: '/shown.jpg',
        currentMobile: null,
        hasTmdbFailed: false,
        canUpload: false,
        originalLanguage: 'en',
        blockedLanguages: ['ru'],
        own: [
          {
            path: `/own/${own}`,
            image: expect.objectContaining({ small: `/api/media-images/w342/${own}` }),
            language: null,
            ...SIZE,
          },
        ],
        tmdb: ['uk', 'en'].map((language) => ({
          path: `/${language}.jpg`,
          image: expect.objectContaining({
            small: expect.stringMatching(new RegExp(`w342/${language}\\.jpg$`)),
          }),
          language,
          ...SIZE,
        })),
      });
    });

    it('says when TMDB does not answer', async () => {
      imageSource.listImages.mockRejectedValue(new Error('timeout'));

      const { body } = await send('get', `titles/${MEDIA_ID}/images?kind=backdrop`).expect(200);
      expect(body.data).toEqual({
        current: null,
        currentMobile: '/phone.jpg',
        own: [],
        tmdb: [],
        hasTmdbFailed: true,
        canUpload: false,
        originalLanguage: 'en',
        blockedLanguages: ['ru'],
      });
    });

    it('refuses an unknown kind, a broken id and an unknown title', async () => {
      await send('get', `titles/${MEDIA_ID}/images`).expect(400);
      await send('get', `titles/${MEDIA_ID}/images?kind=logo`).expect(400);
      await send('get', 'titles/the-bear/images?kind=poster').expect(400);
      images.findTitle.mockResolvedValue(null);
      await send('get', `titles/${MEDIA_ID}/images?kind=poster`).expect(404);
    });
  });

  describe('trailers', () => {
    const KEY = 'dQw4w9WgXcQ';
    const TRAILER = {
      key: KEY,
      name: 'Офіційний трейлер',
      language: 'uk',
      isAdded: true,
      isEdited: false,
      headSeq: 1,
      changedBy: { username: 'owner', changedAt: RECORD.createdAt },
    };
    const LISTED = { shown: [TRAILER], hidden: [], originalLanguage: 'en' };
    const ANSWER = {
      ...LISTED,
      shown: [
        { ...TRAILER, changedBy: { username: 'owner', changedAt: '2026-12-28T12:00:00.000Z' } },
      ],
      limit: 6,
      blockedLanguages: ['ru'],
    };
    const TRAILER_FIX = {
      clientKey: randomUUID(),
      mediaItemId: MEDIA_ID,
      key: KEY,
      expectedHeadSeq: 0,
      action: 'add',
      name: 'Офіційний трейлер',
      language: 'uk',
    };

    beforeEach(() => {
      languages.listBlockedLanguages.mockResolvedValue(['ru']);
      videos.findVideo.mockResolvedValue({ name: 'Official Trailer' });
      trailers.list.mockResolvedValue(LISTED);
    });

    it('lists them with the rules of this server', async () => {
      const { body } = await send('get', `titles/${MEDIA_ID}/trailers`).expect(200);
      expect(body.data).toEqual(ANSWER);
      await send('get', 'titles/the-bear/trailers').expect(400);
    });

    it('finds a video by its link', async () => {
      trailers.find.mockResolvedValue({ status: 'new', text: null, headSeq: 0 });

      const { body } = await send('post', 'trailer-lookups')
        .send({ mediaItemId: MEDIA_ID, url: `https://youtu.be/${KEY}` })
        .expect(200);

      expect(body.data).toEqual({
        key: KEY,
        name: 'Official Trailer',
        language: null,
        status: 'new',
        headSeq: 0,
      });
    });

    it.each(['', 'https://vimeo.com/1', `https://youtu.be/${'a'.repeat(300)}`])(
      'does not look for %p',
      async (url) => {
        await send('post', 'trailer-lookups').send({ mediaItemId: MEDIA_ID, url }).expect(400);
        expect(videos.findVideo).not.toHaveBeenCalled();
      },
    );

    it('publishes and answers with the new list', async () => {
      trailers.publish.mockResolvedValue({
        title: TITLE,
        change: {
          field: FixField.MEDIA_VIDEOS,
          overrideId: 'row',
          revisionId: REVISION_ID,
          seq: 1,
        },
        trailers: LISTED,
      });

      const { body } = await send('post', 'trailer-fixes').send(TRAILER_FIX).expect(200);

      expect(body.data).toEqual({
        change: { field: 'media.videos', revisionId: REVISION_ID, seq: 1 },
        trailers: ANSWER,
      });
      expect(trailers.publish).toHaveBeenCalledWith({
        mediaItemId: MEDIA_ID,
        key: KEY,
        expectedHeadSeq: 0,
        change: { action: 'add', text: { name: 'Офіційний трейлер', language: 'uk' } },
        clientKey: TRAILER_FIX.clientKey,
        actorId: adminId,
        now: expect.any(Date),
      });
      expect(pages.invalidateMediaPage).toHaveBeenCalledWith('show', 'the-bear');
    });

    it.each([
      ['an unknown action', { action: 'delete' }],
      ['a link for a key', { key: `https://youtu.be/${KEY}` }],
      ['a broken key', { key: `${KEY}\n` }],
      ['no number of the latest change', { expectedHeadSeq: undefined }],
      ['no form key', { clientKey: undefined }],
      ['a new trailer without a language', { language: undefined }],
    ])('refuses %s', async (_, over) => {
      await send('post', 'trailer-fixes')
        .send({ ...TRAILER_FIX, ...over })
        .expect(400);
      expect(trailers.publish).not.toHaveBeenCalled();
    });

    it('does not take a trailer among texts and pictures', async () => {
      const { body } = await send('post', 'direct-fixes')
        .send({
          clientKey: randomUUID(),
          mediaItemId: MEDIA_ID,
          changes: [{ field: 'media.videos', seen: null, value: '{}' }],
        })
        .expect(400);
      expect(body.error.details).toEqual({ field: 'media.videos', problem: 'wrong_place' });
    });
  });

  describe('stills', () => {
    const STILL = { path: '/a.jpg', width: 3840, height: 2160, episode: null };
    const STILL_FIX = {
      clientKey: randomUUID(),
      mediaItemId: MEDIA_ID,
      path: STILL.path,
      isHidden: true,
      expectedHeadSeq: 0,
    };

    beforeEach(() => {
      stills.findEdits.mockResolvedValue({ title: TITLE, edits: [], backdropPaths: [] });
      storedStills.listStills.mockResolvedValue([STILL]);
    });

    it('lists shown and hidden ones', async () => {
      const { body } = await send('get', `titles/${MEDIA_ID}/stills`).expect(200);
      expect(body.data).toEqual({
        shown: [{ ...STILL, headSeq: 0, changedBy: null }],
        hidden: [],
      });
      await send('get', 'titles/the-bear/stills').expect(400);
    });

    it('hides one and refreshes the page', async () => {
      stills.publish.mockResolvedValue({
        title: TITLE,
        change: {
          field: FixField.MEDIA_STILLS,
          overrideId: 'row',
          revisionId: REVISION_ID,
          seq: 1,
        },
      });

      const { body } = await send('post', 'still-fixes').send(STILL_FIX).expect(200);

      expect(body.data).toEqual({
        change: { field: 'media.stills', revisionId: REVISION_ID, seq: 1 },
      });
      expect(stills.publish).toHaveBeenCalledWith({
        ...STILL_FIX,
        actorId: adminId,
        now: expect.any(Date),
      });
      expect(pages.invalidateMediaPage).toHaveBeenCalledWith('show', 'the-bear');
    });

    it('refuses a picture that is not a still of the title', async () => {
      const { body } = await send('post', 'still-fixes')
        .send({ ...STILL_FIX, path: '/other.jpg' })
        .expect(400);
      expect(body.error.details).toEqual({ field: 'media.stills', problem: 'still_unknown' });
    });

    it.each([
      ['no path', { path: '' }],
      ['no answer whether to hide', { isHidden: undefined }],
      ['no number of the latest change', { expectedHeadSeq: undefined }],
      ['no key of the tap', { clientKey: undefined }],
    ])('refuses %s', async (_, over) => {
      await send('post', 'still-fixes')
        .send({ ...STILL_FIX, ...over })
        .expect(400);
      expect(stills.publish).not.toHaveBeenCalled();
    });

    it('shows a hidden still in the journal as a picture of its own', async () => {
      log.list.mockResolvedValue({
        revisions: [
          {
            ...RECORD,
            field: FixField.MEDIA_STILLS,
            address: null,
            textBefore: null,
            textAfter: null,
            still: { path: '/a.jpg', kind: 'hidden' },
          },
        ],
        nextId: null,
      });
      const { body } = await send('get', 'revisions').expect(200);
      expect(body.data.data[0].still).toEqual({
        image: expect.objectContaining({ large: expect.stringMatching(/w1280\/a\.jpg$/) }),
        kind: 'hidden',
      });
    });
  });

  describe('POST direct-fixes', () => {
    it.each([
      ['media.releaseDate', '2023-02-29', 'bad_date'],
      ['media.runtime', '0', 'bad_number'],
      ['media.ageRating', 'PG-13', 'bad_choice'],
      ['media.stills', 'hidden', 'wrong_place'],
    ])('refuses %s with %p as %s', async (field, value, problem) => {
      const { body } = await send('post', 'direct-fixes')
        .send({
          clientKey: randomUUID(),
          mediaItemId: MEDIA_ID,
          changes: [{ field, seen: null, value }],
        })
        .expect(400);
      expect(body.error.details).toEqual({ field, problem });
      expect(fixes.publishDirectly).not.toHaveBeenCalled();
    });

    it('publishes and answers with what to revert', async () => {
      fixes.publishDirectly.mockResolvedValue({
        title: TITLE,
        languageChanges: [],
        changes: [
          { field: FixField.EPISODE_TITLE, overrideId: 'row', revisionId: REVISION_ID, seq: 1 },
        ],
      });

      const { body } = await send('post', 'direct-fixes').send(FIX).expect(200);

      expect(body.data.changes).toEqual([
        { field: 'episode.title', revisionId: REVISION_ID, seq: 1 },
      ]);
      expect(fixes.publishDirectly).toHaveBeenCalledWith({
        place: { mediaItemId: MEDIA_ID, address: EPISODE },
        anchor: ANCHOR,
        changes: FIX.changes,
        images: [],
        clientKey: FIX.clientKey,
        actorId: adminId,
        now: expect.any(Date),
      });
      expect(pages.invalidateMediaPage).toHaveBeenCalledWith('show', 'the-bear');
    });

    it.each([
      ['no changes', { changes: [] }],
      ['one field twice', { changes: [...FIX.changes, ...FIX.changes] }],
      ['an unknown field', { changes: [{ field: 'slug', seen: null, value: 'x' }] }],
      ['no shown text', { changes: [{ field: 'episode.title', value: 'Диня' }] }],
      ['no new text', { changes: [{ field: 'episode.title', seen: 'Honeydew' }] }],
      ['a number for a text', { changes: [{ field: 'episode.title', seen: null, value: 5 }] }],
      ['an episode without its anchor', { episode: EPISODE }],
      ['no form key', { clientKey: undefined }],
    ])('refuses %s', async (_, over) => {
      await send('post', 'direct-fixes')
        .send({ ...FIX, ...over })
        .expect(400);
      expect(fixes.publishDirectly).not.toHaveBeenCalled();
    });

    it('names the problem of a text', async () => {
      const { body } = await send('post', 'direct-fixes')
        .send({ ...FIX, changes: [{ ...FIX.changes[0], value: ' ' }] })
        .expect(400);

      expect(body.error).toMatchObject({
        code: 'INVALID_FIX_VALUE',
        details: { field: 'episode.title', problem: 'empty' },
      });
    });
  });

  describe('GET revisions', () => {
    it('gives a page with a cursor', async () => {
      log.list.mockResolvedValue({ revisions: [RECORD], nextId: REVISION_ID });

      const { body } = await send(
        'get',
        `revisions?filter=reverted&search=${encodeURIComponent(' ведмідь ')}&limit=1`,
      ).expect(200);

      expect(log.list).toHaveBeenCalledWith({
        mediaItemId: null,
        onlyReverted: true,
        search: 'ведмідь',
        afterId: null,
        limit: 1,
      });
      expect(body.data.nextCursor).toBe(REVISION_ID);
      expect(body.data.data).toEqual([
        {
          id: REVISION_ID,
          origin: 'direct',
          title: { id: MEDIA_ID, type: 'show', slug: 'the-bear', title: 'Ведмідь', poster: null },
          seasonNumber: 1,
          episodeNumber: 4,
          field: 'episode.title',
          textBefore: 'Honeydew',
          pictureBefore: null,
          isBeforeOurs: false,
          textAfter: 'Диня',
          pictureAfter: null,
          isAfterOurs: true,
          trailer: null,
          still: null,
          actor: null,
          reason: null,
          isReverted: false,
          createdAt: '2026-12-28T12:00:00.000Z',
        },
      ]);
    });

    it('shows everything by default, also for an empty search', async () => {
      log.list.mockResolvedValue({ revisions: [], nextId: null });

      await send('get', 'revisions?search=').expect(200);
      expect(log.list).toHaveBeenCalledWith({
        mediaItemId: null,
        onlyReverted: false,
        search: null,
        afterId: null,
        limit: 30,
      });
    });

    it('can show only one title', async () => {
      log.list.mockResolvedValue({ revisions: [], nextId: null });

      await send('get', `revisions?mediaItemId=${MEDIA_ID}`).expect(200);
      expect(log.list).toHaveBeenCalledWith(expect.objectContaining({ mediaItemId: MEDIA_ID }));
    });

    it.each([
      'filter=mine',
      'limit=0',
      'limit=101',
      'cursor=5',
      'mediaItemId=the-bear',
      `search=${'a'.repeat(101)}`,
    ])('refuses %s', async (query) => {
      await send('get', `revisions?${query}`).expect(400);
    });
  });

  describe('a single revision', () => {
    it('answers 404 for an unknown one and 400 for a broken id', async () => {
      log.findHistory.mockResolvedValue(null);

      await send('get', `revisions/${REVISION_ID}`).expect(404);
      await send('get', 'revisions/latest').expect(400);
    });

    it('reverts with a trimmed reason', async () => {
      const change = {
        field: FixField.EPISODE_TITLE,
        overrideId: 'row',
        revisionId: randomUUID(),
        seq: 2,
      };
      fixes.revert.mockResolvedValue({ title: TITLE, change });

      const { body } = await send('post', `revisions/${REVISION_ID}/revert`)
        .send({ expectedHeadSeq: 1, reason: { code: 'other', note: ' Помилка ' } })
        .expect(200);

      expect(fixes.revert).toHaveBeenCalledWith({
        revisionId: REVISION_ID,
        expectedHeadSeq: 1,
        reason: { code: 'other', note: 'Помилка' },
        actorId: adminId,
        now: expect.any(Date),
      });
      expect(body.data).toEqual({ field: 'episode.title', revisionId: change.revisionId, seq: 2 });
    });

    it.each([
      ['no number of the latest change', {}],
      ['an unknown reason', { expectedHeadSeq: 1, reason: { code: 'boring' } }],
    ])('does not revert with %s', async (_, body) => {
      await send('post', `revisions/${REVISION_ID}/revert`).send(body).expect(400);
      expect(fixes.revert).not.toHaveBeenCalled();
    });
  });
});
