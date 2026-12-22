import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';

import { MediaType } from '../src/common/enums/media-type.enum';
import { ImageMapper } from '../src/common/mappers/image.mapper';
import { AuthModule } from '../src/modules/auth/auth.module';
import { REFRESH_TOKENS_REPOSITORY } from '../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import {
  NOTIFICATION_TRIGGER,
  type NotificationPeople,
  type NotificationPerson,
} from '../src/modules/user-actions/domain/entities/user-notification.entity';
import {
  type IPersonWorkNotificationRepository,
  PERSON_WORK_NOTIFICATION_REPOSITORY,
} from '../src/modules/user-actions/domain/repositories/person-work-notification.repository.interface';
import {
  type NotificationWithMedia,
  USER_NOTIFICATION_REPOSITORY,
} from '../src/modules/user-actions/domain/repositories/user-notification.repository.interface';
import { UserActionsModule } from '../src/modules/user-actions/user-actions.module';
import { USERS_REPOSITORY } from '../src/modules/users/domain/repositories/users.repository.interface';
import { createE2eApp, createE2eTestingModule } from './support/e2e-testing-module';
import { testUuid } from './support/test-uuid';
import { InMemoryRefreshTokensRepository, InMemoryUsersRepository } from './users/_fakes';

const USER_ID = testUuid('person-work-user');
const NEW_FILM_ID = testUuid('new-film');
const QUIET_SHOW_ID = testUuid('quiet-show');
const RELEASED_FILM_ID = testUuid('released-film');

const person = (
  tmdbId: number,
  name: string,
  profilePath: string | null,
  groups: NotificationPerson['groups'],
): NotificationPerson => ({
  tmdbId,
  name,
  slug: name.toLowerCase().replace(/ /g, '-'),
  profile: ImageMapper.toProfile(profilePath),
  groups,
});

const followedInNewFilm = [
  person(17419, 'Bryan Cranston', '/cranston.jpg', ['acting']),
  person(84497, 'Aaron Paul', null, ['acting']),
  person(66, 'Vince Gilligan', null, ['directing', 'creator']),
  person(1, 'Anna Gunn', null, ['acting']),
];

const notification = (
  id: string,
  mediaItemId: string,
  trigger: NotificationWithMedia['trigger'],
  payload: NotificationWithMedia['payload'],
): NotificationWithMedia => ({
  id: testUuid(id),
  userId: USER_ID,
  mediaItemId,
  subscriptionId: null,
  trigger,
  payload,
  isRead: false,
  readAt: null,
  createdAt: new Date('2026-12-09T05:00:00.000Z'),
  mediaSummary: {
    id: mediaItemId,
    type: MediaType.MOVIE,
    title: id,
    slug: id,
    poster: null,
  },
});

const storedNotifications: NotificationWithMedia[] = [
  notification('new-film', NEW_FILM_ID, NOTIFICATION_TRIGGER.PERSON_NEW_WORK, {
    workKind: 'announced',
  }),
  notification('quiet-show', QUIET_SHOW_ID, NOTIFICATION_TRIGGER.PERSON_NEW_WORK, {
    workKind: 'announced',
  }),
  notification('released-film', RELEASED_FILM_ID, NOTIFICATION_TRIGGER.RELEASE, {
    airDate: '2026-12-08T00:00:00.000Z',
    releaseKind: 'digital',
    releaseCountry: 'UA',
  }),
];

const notificationRepo = {
  listWithMedia: async (userId: string) =>
    storedNotifications.filter((stored) => stored.userId === userId),
  countGroups: async (userId: string) => {
    const own = storedNotifications.filter((stored) => stored.userId === userId);
    const unread = own.filter((stored) => !stored.isRead);
    return { total: own.length, unread: unread.length, latestUnreadAt: null };
  },
};

const followedPeopleByTitle = new Map([[NEW_FILM_ID, followedInNewFilm]]);
const personWorkLookups: string[][] = [];

const personWorkRepo: Pick<IPersonWorkNotificationRepository, 'findFollowedPeople'> = {
  findFollowedPeople: async (userId, mediaItemIds, limit) => {
    personWorkLookups.push(mediaItemIds);
    const byTitle = new Map<string, NotificationPeople>();
    if (userId !== USER_ID) return byTitle;
    for (const mediaItemId of mediaItemIds) {
      const people = followedPeopleByTitle.get(mediaItemId);
      if (people)
        byTitle.set(mediaItemId, { people: people.slice(0, limit), total: people.length });
    }
    return byTitle;
  },
};

describe('Person work notifications e2e', () => {
  let app: INestApplication;
  let token: string;

  const listNotifications = () =>
    request(app.getHttpServer())
      .get('/api/me/notifications')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

  const itemFor = (body: { data: { data: { mediaSummary: { id: string } }[] } }, id: string) =>
    body.data.data.find((item) => item.mediaSummary.id === id) as Record<string, unknown>;

  beforeAll(async () => {
    const moduleFixture = await createE2eTestingModule({
      imports: [AuthModule, UserActionsModule],
    })
      .overrideProvider(USERS_REPOSITORY)
      .useValue(new InMemoryUsersRepository())
      .overrideProvider(REFRESH_TOKENS_REPOSITORY)
      .useValue(new InMemoryRefreshTokensRepository())
      .overrideProvider(USER_NOTIFICATION_REPOSITORY)
      .useValue(notificationRepo)
      .overrideProvider(PERSON_WORK_NOTIFICATION_REPOSITORY)
      .useValue(personWorkRepo)
      .compile();
    app = await createE2eApp(moduleFixture);

    const config = app.get(ConfigService);
    token = await app
      .get(JwtService)
      .signAsync(
        { sub: USER_ID, email: 'person-work@example.com', role: 'user' },
        { secret: config.get<string>('auth.accessTokenSecret'), expiresIn: '15m' },
      );
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    personWorkLookups.length = 0;
  });

  it('lists up to three followed people of the title with the full count', async () => {
    const { body } = await listNotifications();

    const item = itemFor(body, NEW_FILM_ID);
    expect(item.trigger).toBe('person_new_work');
    expect(item.payload).toEqual({ workKind: 'announced' });
    expect(item.peopleCount).toBe(4);
    expect(item.people).toEqual([
      {
        tmdbId: 17419,
        name: 'Bryan Cranston',
        slug: 'bryan-cranston',
        profile: ImageMapper.toProfile('/cranston.jpg'),
        groups: ['acting'],
      },
      { tmdbId: 84497, name: 'Aaron Paul', slug: 'aaron-paul', profile: null, groups: ['acting'] },
      {
        tmdbId: 66,
        name: 'Vince Gilligan',
        slug: 'vince-gilligan',
        profile: null,
        groups: ['directing', 'creator'],
      },
    ]);
  });

  it('shows no people when the user follows nobody in the title any more', async () => {
    const { body } = await listNotifications();

    const item = itemFor(body, QUIET_SHOW_ID);
    expect(item.people).toEqual([]);
    expect(item.peopleCount).toBe(0);
  });

  it('keeps other notification types unchanged', async () => {
    const { body } = await listNotifications();

    const item = itemFor(body, RELEASED_FILM_ID);
    expect(item).not.toHaveProperty('people');
    expect(item).not.toHaveProperty('peopleCount');
    expect(item.payload).toEqual({
      airDate: '2026-12-08T00:00:00.000Z',
      releaseKind: 'digital',
      releaseCountry: 'UA',
    });
  });

  it('resolves the people of the whole page in one lookup', async () => {
    await listNotifications();

    expect(personWorkLookups).toEqual([[NEW_FILM_ID, QUIET_SHOW_ID]]);
  });
});
