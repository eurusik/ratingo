import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller';
import { PushDevicesService } from '@/modules/user-actions/application/push/push-devices.service';
import { NotificationsService } from '@/modules/user-actions/application/notifications.service';

describe('NotificationsController', () => {
  let controller: NotificationsController;
  let notificationsService: any;

  const mockUser = { id: 'user-123' };
  const markActive = jest.fn();

  const mockNotification = {
    id: 'notif-1',
    trigger: 'new_season',
    payload: { seasonNumber: 3 },
    isRead: false,
    createdAt: new Date('2025-01-15T10:00:00Z'),
    mediaSummary: {
      id: 'media-1',
      type: 'show',
      title: 'Breaking Bad',
      slug: 'breaking-bad',
      poster: null,
    },
  };

  beforeEach(async () => {
    notificationsService = {
      listWithMedia: jest.fn(),
      getUnreadSummary: jest.fn(),
      markAsRead: jest.fn(),
      markAllAsRead: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        { provide: NotificationsService, useValue: notificationsService },
        { provide: PushDevicesService, useValue: { markActive } },
      ],
    }).compile();

    controller = module.get<NotificationsController>(NotificationsController);
  });

  describe('list', () => {
    it('never returns who reacted from the stored payload', async () => {
      notificationsService.listWithMedia.mockResolvedValue({
        data: [
          {
            ...mockNotification,
            trigger: 'review_reaction',
            payload: { reviewId: 'review-1', actorId: 'secret-id' },
            reaction: {
              reviewId: 'review-1',
              replyId: null,
              actor: { username: null, avatarUrl: null, anonymous: true },
              othersCount: 0,
              reactions: ['fire'],
              excerpt: null,
              threadMuted: false,
            },
          },
        ],
        unreadCount: 1,
        total: 1,
        hasMore: false,
      });

      const [item] = (await controller.list(mockUser, { limit: 10, offset: 0 })).data;

      expect(item.payload).toEqual({ reviewId: 'review-1' });
      expect(item.reaction?.actor).toEqual({
        username: 'Анонім',
        avatarUrl: null,
        anonymous: true,
      });
      expect(JSON.stringify(item)).not.toContain('secret-id');
    });

    it('should return notifications with unread count, total, and hasMore', async () => {
      notificationsService.listWithMedia.mockResolvedValue({
        data: [mockNotification],
        unreadCount: 1,
        latestUnreadAt: new Date('2025-01-15T10:05:00.000Z'),
        total: 5,
        hasMore: true,
      });

      const result = await controller.list(mockUser, { limit: 10, offset: 0 });

      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe('notif-1');
      expect(result.data[0].trigger).toBe('new_season');
      expect(result.data[0].createdAt).toBe('2025-01-15T10:00:00.000Z');
      expect(result.unreadCount).toBe(1);
      expect(result.latestUnreadAt).toBe('2025-01-15T10:05:00.000Z');
      expect(result.total).toBe(5);
      expect(result.hasMore).toBe(true);
      expect(notificationsService.listWithMedia).toHaveBeenCalledWith('user-123', 10, 0, undefined);
    });

    it('should pass unread filter to service', async () => {
      notificationsService.listWithMedia.mockResolvedValue({
        data: [],
        unreadCount: 0,
        total: 0,
        hasMore: false,
      });

      await controller.list(mockUser, { limit: 20, offset: 0, unread: true });

      expect(notificationsService.listWithMedia).toHaveBeenCalledWith('user-123', 20, 0, true);
    });

    it('should use default pagination when not provided', async () => {
      notificationsService.listWithMedia.mockResolvedValue({
        data: [],
        unreadCount: 0,
        total: 0,
        hasMore: false,
      });

      await controller.list(mockUser, {});

      expect(notificationsService.listWithMedia).toHaveBeenCalledWith(
        'user-123',
        undefined,
        undefined,
        undefined,
      );
    });
  });

  describe('getUnreadCount', () => {
    it('returns the unread count and the time of the newest unread notification', async () => {
      notificationsService.getUnreadSummary.mockResolvedValue({
        unreadCount: 5,
        latestUnreadAt: new Date('2026-12-22T07:00:00.123Z'),
      });

      await expect(controller.getUnreadCount(mockUser)).resolves.toEqual({
        unreadCount: 5,
        latestUnreadAt: '2026-12-22T07:00:00.123Z',
      });
      expect(notificationsService.getUnreadSummary).toHaveBeenCalledWith('user-123');
      expect(markActive).toHaveBeenCalledWith('user-123');
    });

    it('returns no time when everything is read', async () => {
      notificationsService.getUnreadSummary.mockResolvedValue({
        unreadCount: 0,
        latestUnreadAt: null,
      });

      await expect(controller.getUnreadCount(mockUser)).resolves.toEqual({
        unreadCount: 0,
        latestUnreadAt: null,
      });
    });
  });

  describe('markAsRead', () => {
    it('should mark notification as read', async () => {
      notificationsService.markAsRead.mockResolvedValue(true);

      const result = await controller.markAsRead(mockUser, 'notif-1');

      expect(result.success).toBe(true);
      expect(notificationsService.markAsRead).toHaveBeenCalledWith('notif-1', 'user-123');
    });

    it('should return false when notification not found', async () => {
      notificationsService.markAsRead.mockResolvedValue(false);

      const result = await controller.markAsRead(mockUser, 'notif-999');

      expect(result.success).toBe(false);
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all notifications as read', async () => {
      notificationsService.markAllAsRead.mockResolvedValue(3);

      const result = await controller.markAllAsRead(mockUser);

      expect(result.success).toBe(true);
      expect(result.count).toBe(3);
      expect(notificationsService.markAllAsRead).toHaveBeenCalledWith('user-123');
    });
  });
});
