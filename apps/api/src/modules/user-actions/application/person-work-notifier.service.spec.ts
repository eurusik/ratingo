import { Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';

import {
  type NotificationPeople,
  type PersonWorkTitle,
} from '../domain/entities/user-notification.entity';
import { type INotifiableTitlePort } from '../domain/ports/notifiable-title.port';
import {
  type IPersonWorkNotificationRepository,
  type PersonWorkClaim,
  type PersonWorkDelivery,
} from '../domain/repositories/person-work-notification.repository.interface';

import { PersonWorkNotifier } from './person-work-notifier.service';

const NOW = new Date('2026-12-09T12:00:00Z');
const EVENT_TIME = new Date('2026-12-09T04:30:00Z');
const BEFORE_EVENT = new Date('2026-12-01T00:00:00Z');
const AFTER_EVENT = new Date('2026-12-09T08:00:00Z');
const OUTSIDE_WINDOW = new Date('2026-11-01T00:00:00Z');
const INSIDE_WINDOW = new Date('2026-11-20T00:00:00Z');
const OTHER_TITLE: PersonWorkTitle = { mediaType: MediaType.SHOW, titleTmdbId: 1399 };

const TITLE: PersonWorkTitle = { mediaType: MediaType.MOVIE, titleTmdbId: 550 };
const MEDIA_ITEM_ID = 'media-550';

interface StoredEvent {
  id: string;
  personId: string;
  title: PersonWorkTitle;
  creditGroups: string[];
  occurredAt: Date;
  notifiedAt: Date | null;
}

interface StoredFollow {
  userId: string;
  personId: string;
  notifyGroups: string[] | null;
  createdAt: Date;
}

const titleKey = (title: PersonWorkTitle) => `${title.mediaType}_${title.titleTmdbId}`;
const sameTitle = (a: PersonWorkTitle, b: PersonWorkTitle) => titleKey(a) === titleKey(b);

class InMemoryPersonWorkNotifications
  implements IPersonWorkNotificationRepository, INotifiableTitlePort
{
  readonly events: StoredEvent[] = [];
  readonly follows: StoredFollow[] = [];
  readonly adultPeople = new Set<string>();
  readonly notifications = new Set<string>();
  readonly unnotifiableTitles = new Set<string>();
  failNextNotify = false;

  markNotNotifiable(title: PersonWorkTitle): void {
    this.unnotifiableTitles.add(titleKey(title));
  }

  addEvent(
    personId: string,
    creditGroups: string[],
    overrides: Partial<Pick<StoredEvent, 'title' | 'occurredAt'>> = {},
  ): void {
    this.events.push({
      id: `event-${this.events.length + 1}`,
      personId,
      title: TITLE,
      creditGroups,
      occurredAt: EVENT_TIME,
      notifiedAt: null,
      ...overrides,
    });
  }

  follow(userId: string, personId: string, overrides: Partial<StoredFollow> = {}): void {
    this.follows.push({
      userId,
      personId,
      notifyGroups: null,
      createdAt: BEFORE_EVENT,
      ...overrides,
    });
  }

  async findNotifiableMediaItemId(title: PersonWorkTitle): Promise<string | null> {
    return this.isNotifiable(title) ? MEDIA_ITEM_ID : null;
  }

  async notifyFollowersOfUnclaimedEvents(
    title: PersonWorkTitle,
    mediaItemId: string,
    { claimedAt, notifySince }: PersonWorkClaim,
  ): Promise<PersonWorkDelivery> {
    if (this.failNextNotify) {
      this.failNextNotify = false;
      throw new Error('insert failed');
    }
    const claimed = this.events.filter((e) => sameTitle(e.title, title) && !e.notifiedAt);
    let notifications = 0;
    for (const event of claimed) {
      event.notifiedAt = claimedAt;
      if (event.occurredAt < notifySince) continue;
      for (const follow of this.followersOf(event)) {
        const key = `${follow.userId}|${mediaItemId}`;
        if (this.notifications.has(key)) continue;
        this.notifications.add(key);
        notifications++;
      }
    }
    return { claimedEvents: claimed.length, notifications };
  }

  async findNotifiableTitlesWithUnclaimedEvents(
    since: Date,
    limit: number,
  ): Promise<PersonWorkTitle[]> {
    const newestEventByTitle = new Map<string, StoredEvent>();
    for (const event of this.events) {
      if (event.notifiedAt || event.occurredAt < since) continue;
      if (!this.isNotifiable(event.title) || this.followersOf(event).length === 0) continue;
      const newest = newestEventByTitle.get(titleKey(event.title));
      if (!newest || newest.occurredAt < event.occurredAt) {
        newestEventByTitle.set(titleKey(event.title), event);
      }
    }
    return [...newestEventByTitle.values()]
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .slice(0, limit)
      .map((event) => event.title);
  }

  async findFollowedPeople(): Promise<Map<string, NotificationPeople>> {
    return new Map();
  }

  private isNotifiable(title: PersonWorkTitle): boolean {
    return !this.unnotifiableTitles.has(titleKey(title));
  }

  private followersOf(event: StoredEvent): StoredFollow[] {
    if (this.adultPeople.has(event.personId)) return [];
    return this.follows.filter(
      (follow) =>
        follow.personId === event.personId &&
        follow.createdAt < event.occurredAt &&
        (follow.notifyGroups === null ||
          follow.notifyGroups.some((group) => event.creditGroups.includes(group))),
    );
  }
}

function setup() {
  const repository = new InMemoryPersonWorkNotifications();
  const notifier = new PersonWorkNotifier(repository, repository, { now: () => NOW });
  const usersNotified = () => [...repository.notifications].map((key) => key.split('|')[0]);
  return { repository, notifier, usersNotified };
}

describe('PersonWorkNotifier', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends one notification per user however many followed people are in the title', async () => {
    const { repository, notifier, usersNotified } = setup();
    ['actor-a', 'actor-b', 'director-c'].forEach((personId) => {
      repository.addEvent(personId, ['acting']);
      repository.follow('user-1', personId);
    });
    repository.follow('user-2', 'actor-b');

    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(2);

    expect(usersNotified().sort()).toEqual(['user-1', 'user-2']);
  });

  it('skips a follower who followed after the event happened', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.addEvent('actor-a', ['acting']);
    repository.follow('user-late', 'actor-a', { createdAt: AFTER_EVENT });

    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(0);

    expect(usersNotified()).toEqual([]);
  });

  it('respects the roles a follow asks for', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.addEvent('person-a', ['acting']);
    repository.follow('user-director-only', 'person-a', { notifyGroups: ['directing'] });
    repository.follow('user-acting', 'person-a', { notifyGroups: ['acting', 'writing'] });

    await notifier.notifyPersonWork(TITLE);

    expect(usersNotified()).toEqual(['user-acting']);
  });

  it('ignores events of adult people but still claims them', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.addEvent('adult-a', ['acting']);
    repository.adultPeople.add('adult-a');
    repository.follow('user-1', 'adult-a');

    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(0);

    expect(usersNotified()).toEqual([]);
    expect(repository.events[0].notifiedAt).toEqual(NOW);
  });

  it('leaves the events unclaimed and sends nothing for a title that is not notifiable', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.markNotNotifiable(TITLE);
    repository.addEvent('actor-a', ['acting']);
    repository.follow('user-1', 'actor-a');

    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(0);

    expect(usersNotified()).toEqual([]);
    expect(repository.events[0].notifiedAt).toBeNull();
  });

  it('leaves the events unclaimed when the notifications cannot be written', async () => {
    const { repository, notifier } = setup();
    repository.addEvent('actor-a', ['acting']);
    repository.follow('user-1', 'actor-a');
    repository.failNextNotify = true;

    await expect(notifier.notifyPersonWork(TITLE)).rejects.toThrow('insert failed');

    expect(repository.events[0].notifiedAt).toBeNull();
  });

  it('creates nothing twice when the job is retried after a failure', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.addEvent('actor-a', ['acting']);
    repository.follow('user-1', 'actor-a');
    repository.failNextNotify = true;

    await expect(notifier.notifyPersonWork(TITLE)).rejects.toThrow();
    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(1);
    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(0);

    expect(usersNotified()).toEqual(['user-1']);
  });

  it('claims an event older than the notify window without notifying anyone', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.addEvent('actor-a', ['acting'], { occurredAt: OUTSIDE_WINDOW });
    repository.follow('user-1', 'actor-a', { createdAt: new Date('2026-10-01T00:00:00Z') });

    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(0);

    expect(usersNotified()).toEqual([]);
    expect(repository.events[0].notifiedAt).toEqual(NOW);
  });

  it('notifies an event inside the notify window', async () => {
    const { repository, notifier, usersNotified } = setup();
    repository.addEvent('actor-a', ['acting'], { occurredAt: INSIDE_WINDOW });
    repository.follow('user-1', 'actor-a', { createdAt: new Date('2026-10-01T00:00:00Z') });

    await expect(notifier.notifyPersonWork(TITLE)).resolves.toBe(1);

    expect(usersNotified()).toEqual(['user-1']);
  });

  describe('sweepUnclaimedTitles', () => {
    it('notifies every title that still has unclaimed events inside the window', async () => {
      const { repository, notifier, usersNotified } = setup();
      repository.addEvent('actor-a', ['acting']);
      repository.addEvent('actor-b', ['acting'], { title: OTHER_TITLE });
      repository.follow('user-1', 'actor-a');
      repository.follow('user-2', 'actor-b');

      await expect(notifier.sweepUnclaimedTitles()).resolves.toBe(2);

      expect(usersNotified().sort()).toEqual(['user-1', 'user-2']);
      expect(repository.events.every((event) => event.notifiedAt !== null)).toBe(true);
    });

    it('keeps sweeping the other titles when one title fails', async () => {
      const { repository, notifier, usersNotified } = setup();
      repository.addEvent('actor-a', ['acting']);
      repository.addEvent('actor-b', ['acting'], { title: OTHER_TITLE });
      repository.follow('user-1', 'actor-a');
      repository.follow('user-2', 'actor-b');
      repository.failNextNotify = true;

      await expect(notifier.sweepUnclaimedTitles()).resolves.toBe(1);

      expect(usersNotified()).toEqual(['user-2']);
      expect(repository.events[0].notifiedAt).toBeNull();
    });

    it('leaves events outside the window alone', async () => {
      const { repository, notifier } = setup();
      repository.addEvent('actor-a', ['acting'], { occurredAt: OUTSIDE_WINDOW });
      repository.follow('user-1', 'actor-a', { createdAt: new Date('2026-10-01T00:00:00Z') });

      await expect(notifier.sweepUnclaimedTitles()).resolves.toBe(0);

      expect(repository.events[0].notifiedAt).toBeNull();
    });

    it('keeps the events of a title that is still not notifiable for the next sweep', async () => {
      const { repository, notifier } = setup();
      repository.markNotNotifiable(TITLE);
      repository.addEvent('actor-a', ['acting']);
      repository.follow('user-1', 'actor-a');

      await expect(notifier.sweepUnclaimedTitles()).resolves.toBe(0);

      expect(repository.events[0].notifiedAt).toBeNull();
    });

    it('sweeps the newest titles first', async () => {
      const { repository, notifier } = setup();
      const notifyOrder = jest.spyOn(repository, 'notifyFollowersOfUnclaimedEvents');
      repository.addEvent('actor-a', ['acting'], { occurredAt: INSIDE_WINDOW });
      repository.addEvent('actor-b', ['acting'], { title: OTHER_TITLE });
      repository.follow('user-1', 'actor-a', { createdAt: OUTSIDE_WINDOW });
      repository.follow('user-1', 'actor-b');

      await notifier.sweepUnclaimedTitles();

      expect(notifyOrder.mock.calls.map(([title]) => title)).toEqual([OTHER_TITLE, TITLE]);
    });

    it('counts a title that stopped being notifiable as skipped and logs it at debug', async () => {
      const { repository, notifier } = setup();
      const debug = jest.spyOn(Logger.prototype, 'debug').mockImplementation();
      const info = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      repository.addEvent('actor-a', ['acting']);
      repository.follow('user-1', 'actor-a');
      jest
        .spyOn(repository, 'findNotifiableTitlesWithUnclaimedEvents')
        .mockResolvedValueOnce([TITLE]);
      repository.markNotNotifiable(TITLE);

      await expect(notifier.sweepUnclaimedTitles()).resolves.toBe(0);

      expect(debug).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'person-work.notify.skipped', ...TITLE }),
      );
      expect(info.mock.calls).toEqual([
        [
          {
            message: 'person-work.sweep.finished',
            titles: 1,
            skippedTitles: 1,
            failedTitles: 0,
            claimedEvents: 0,
            notifications: 0,
          },
        ],
      ]);
    });

    it('writes one summary line per run and no line per title', async () => {
      const { repository, notifier } = setup();
      const info = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      repository.addEvent('actor-a', ['acting']);
      repository.addEvent('actor-b', ['acting'], { title: OTHER_TITLE });
      repository.follow('user-1', 'actor-a');
      repository.follow('user-2', 'actor-b');

      await notifier.sweepUnclaimedTitles();
      await notifier.sweepUnclaimedTitles();

      expect(info.mock.calls.map(([record]) => record)).toEqual([
        expect.objectContaining({
          message: 'person-work.sweep.finished',
          titles: 2,
          notifications: 2,
        }),
        expect.objectContaining({
          message: 'person-work.sweep.finished',
          titles: 0,
          notifications: 0,
        }),
      ]);
    });
  });
});
