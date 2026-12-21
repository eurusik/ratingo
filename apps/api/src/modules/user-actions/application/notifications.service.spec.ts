import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { USER_NOTIFICATION_REPOSITORY } from '../domain/repositories/user-notification.repository.interface';
import { PERSON_WORK_NOTIFICATION_REPOSITORY } from '../domain/repositories/person-work-notification.repository.interface';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let notificationRepo: any;
  let personWorkRepo: { findFollowedPeople: jest.Mock };

  beforeEach(async () => {
    notificationRepo = {
      listWithMedia: jest.fn(),
      countUnread: jest.fn(),
      countTotal: jest.fn(),
      markAsRead: jest.fn(),
      markAllAsRead: jest.fn(),
      createMany: jest.fn(),
      findReplySources: jest.fn().mockResolvedValue(new Map()),
    };

    personWorkRepo = { findFollowedPeople: jest.fn().mockResolvedValue(new Map()) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: USER_NOTIFICATION_REPOSITORY, useValue: notificationRepo },
        { provide: PERSON_WORK_NOTIFICATION_REPOSITORY, useValue: personWorkRepo },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  describe('listWithMedia', () => {
    it('adds the reply view to reply notifications and drops ones whose reply is gone', async () => {
      const replyNotification = (id: string, replyId: string) => ({
        id,
        isRead: false,
        trigger: 'review_reply',
        payload: { reviewId: 'review-1', replyId },
        replyGroup: { size: 2, actorIds: ['andrii', 'marta'] },
      });
      notificationRepo.listWithMedia.mockResolvedValue([
        replyNotification('n1', 'reply-live'),
        replyNotification('n2', 'reply-gone'),
        { id: 'n3', isRead: false, trigger: 'new_season', payload: null },
      ]);
      notificationRepo.countTotal.mockResolvedValue(3);
      notificationRepo.countUnread.mockResolvedValue(3);
      notificationRepo.findReplySources.mockResolvedValue(
        new Map([
          [
            'reply-live',
            {
              replyId: 'reply-live',
              reviewId: 'review-1',
              content: 'agree',
              hasSpoiler: false,
              reviewAuthorId: 'user-1',
              actor: { id: 'andrii', username: 'andrii', avatarUrl: null, isProfilePublic: true },
            },
          ],
        ]),
      );

      const result = await service.listWithMedia('user-1');

      expect(notificationRepo.findReplySources).toHaveBeenCalledWith(['reply-live', 'reply-gone']);
      expect(result.data.map((item) => item.id)).toEqual(['n1', 'n3']);
      expect(result.data[0].reply).toMatchObject({
        reason: 'your_review',
        othersCount: 1,
        excerpt: 'agree',
      });
    });

    it('should return notifications with unread count, total, and hasMore', async () => {
      const mockNotifications = [
        { id: 'n1', isRead: false },
        { id: 'n2', isRead: true },
      ];
      notificationRepo.listWithMedia.mockResolvedValue(mockNotifications);
      notificationRepo.countTotal.mockResolvedValue(5);
      notificationRepo.countUnread.mockResolvedValue(1);

      const result = await service.listWithMedia('user-1');

      expect(result.data).toEqual(mockNotifications);
      expect(result.unreadCount).toBe(1);
      expect(result.total).toBe(5);
      expect(result.hasMore).toBe(true);
    });

    it('should skip countUnread when unread filter is true', async () => {
      const mockNotifications = [{ id: 'n1', isRead: false }];
      notificationRepo.listWithMedia.mockResolvedValue(mockNotifications);
      notificationRepo.countTotal.mockResolvedValue(3);

      const result = await service.listWithMedia('user-1', 20, 0, true);

      expect(notificationRepo.countUnread).not.toHaveBeenCalled();
      expect(result.unreadCount).toBe(3);
      expect(result.total).toBe(3);
    });

    it('should call countUnread when no unread filter', async () => {
      const mockNotifications = [
        { id: 'n1', isRead: false },
        { id: 'n2', isRead: true },
      ];
      notificationRepo.listWithMedia.mockResolvedValue(mockNotifications);
      notificationRepo.countTotal.mockResolvedValue(10);
      notificationRepo.countUnread.mockResolvedValue(4);

      const result = await service.listWithMedia('user-1');

      expect(notificationRepo.countUnread).toHaveBeenCalledWith('user-1');
      expect(result.unreadCount).toBe(4);
      expect(result.total).toBe(10);
    });

    it('should calculate hasMore correctly', async () => {
      // Case 1: offset + data.length < total => hasMore = true
      notificationRepo.listWithMedia.mockResolvedValue([{ id: 'n1' }, { id: 'n2' }]);
      notificationRepo.countTotal.mockResolvedValue(5);
      notificationRepo.countUnread.mockResolvedValue(0);

      const result1 = await service.listWithMedia('user-1', 2, 0);
      expect(result1.hasMore).toBe(true);

      // Case 2: offset + data.length >= total => hasMore = false
      notificationRepo.listWithMedia.mockResolvedValue([{ id: 'n4' }, { id: 'n5' }]);
      notificationRepo.countTotal.mockResolvedValue(5);

      const result2 = await service.listWithMedia('user-1', 2, 3);
      expect(result2.hasMore).toBe(false);

      // Case 3: exact boundary offset + data.length === total => hasMore = false
      notificationRepo.listWithMedia.mockResolvedValue([{ id: 'n3' }, { id: 'n4' }, { id: 'n5' }]);
      notificationRepo.countTotal.mockResolvedValue(5);

      const result3 = await service.listWithMedia('user-1', 3, 2);
      expect(result3.hasMore).toBe(false);
    });

    it('should forward pagination params to repository', async () => {
      notificationRepo.listWithMedia.mockResolvedValue([]);
      notificationRepo.countTotal.mockResolvedValue(0);
      notificationRepo.countUnread.mockResolvedValue(0);

      await service.listWithMedia('user-1', 10, 20, true);

      expect(notificationRepo.listWithMedia).toHaveBeenCalledWith('user-1', 10, 20, true);
      expect(notificationRepo.countTotal).toHaveBeenCalledWith('user-1', true);
    });
  });

  describe('listWithMedia - followed people of person work notifications', () => {
    const personWork = (id: string, mediaItemId: string) => ({
      id,
      mediaItemId,
      trigger: 'person_new_work',
    });
    const cranston = {
      tmdbId: 17419,
      name: 'Bryan Cranston',
      slug: 'bryan-cranston',
      profile: null,
      groups: ['acting' as const],
    };

    beforeEach(() => {
      notificationRepo.countTotal.mockResolvedValue(3);
      notificationRepo.countUnread.mockResolvedValue(0);
    });

    it('looks the people up once for every person work title on the page', async () => {
      notificationRepo.listWithMedia.mockResolvedValue([
        personWork('n1', 'm1'),
        { id: 'n2', mediaItemId: 'm2', trigger: 'release' },
        personWork('n3', 'm3'),
      ]);

      await service.listWithMedia('user-1');

      expect(personWorkRepo.findFollowedPeople).toHaveBeenCalledTimes(1);
      expect(personWorkRepo.findFollowedPeople).toHaveBeenCalledWith('user-1', ['m1', 'm3'], 3);
    });

    it('adds the followed people to person work notifications only', async () => {
      notificationRepo.listWithMedia.mockResolvedValue([
        personWork('n1', 'm1'),
        { id: 'n2', mediaItemId: 'm2', trigger: 'release' },
      ]);
      personWorkRepo.findFollowedPeople.mockResolvedValue(
        new Map([['m1', { people: [cranston], total: 4 }]]),
      );

      const { data } = await service.listWithMedia('user-1');

      expect(data[0].followedPeople).toEqual({ people: [cranston], total: 4 });
      expect(data[1]).not.toHaveProperty('followedPeople');
    });

    it('gives an empty list when the user follows nobody in the title any more', async () => {
      notificationRepo.listWithMedia.mockResolvedValue([personWork('n1', 'm1')]);

      const { data } = await service.listWithMedia('user-1');

      expect(data[0].followedPeople).toEqual({ people: [], total: 0 });
    });

    it('skips the lookup when the page has no person work notifications', async () => {
      notificationRepo.listWithMedia.mockResolvedValue([
        { id: 'n2', mediaItemId: 'm2', trigger: 'release' },
      ]);

      await service.listWithMedia('user-1');

      expect(personWorkRepo.findFollowedPeople).not.toHaveBeenCalled();
    });
  });

  describe('markAsRead', () => {
    it('should mark notification as read', async () => {
      notificationRepo.markAsRead.mockResolvedValue(true);

      const result = await service.markAsRead('notif-1', 'user-1');

      expect(result).toBe(true);
      expect(notificationRepo.markAsRead).toHaveBeenCalledWith('notif-1', 'user-1');
    });
  });

  describe('markAllAsRead - read semantics invariant', () => {
    it('should mark all current notifications as read', async () => {
      notificationRepo.markAllAsRead.mockResolvedValue(5);

      const count = await service.markAllAsRead('user-1');

      expect(count).toBe(5);
      expect(notificationRepo.markAllAsRead).toHaveBeenCalledWith('user-1');
    });

    it('should return 0 when no unread notifications', async () => {
      notificationRepo.markAllAsRead.mockResolvedValue(0);

      const count = await service.markAllAsRead('user-1');

      expect(count).toBe(0);
    });
  });

  describe('createFromEvents', () => {
    it('should create notifications from events', async () => {
      notificationRepo.createMany.mockResolvedValue(3);

      const events = [
        { userId: 'u1', mediaItemId: 'm1', subscriptionId: 's1', trigger: 'new_season' as const },
        { userId: 'u2', mediaItemId: 'm1', subscriptionId: 's2', trigger: 'new_season' as const },
        { userId: 'u3', mediaItemId: 'm1', subscriptionId: 's3', trigger: 'new_season' as const },
      ];

      const count = await service.createFromEvents(events);

      expect(count).toBe(3);
      expect(notificationRepo.createMany).toHaveBeenCalledWith(events);
    });

    it('should return 0 for empty events array', async () => {
      const count = await service.createFromEvents([]);

      expect(count).toBe(0);
      expect(notificationRepo.createMany).not.toHaveBeenCalled();
    });
  });
});
