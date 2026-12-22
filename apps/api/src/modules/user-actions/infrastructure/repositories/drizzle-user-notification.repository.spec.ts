import { Test, TestingModule } from '@nestjs/testing';
import { DrizzleUserNotificationRepository } from './drizzle-user-notification.repository';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { DatabaseException } from '@/common/exceptions/database.exception';
import { NotificationsFeedQuery } from '../queries/notifications-feed.query';

describe('DrizzleUserNotificationRepository', () => {
  let repository: DrizzleUserNotificationRepository;
  let mockDb: any;
  let feed: {
    pageGroups: jest.Mock;
    countGroups: jest.Mock;
    replySources: jest.Mock;
  };

  const mockNotificationRow = {
    id: 'notif-1',
    userId: 'user-1',
    mediaItemId: 'media-1',
    subscriptionId: 'sub-1',
    trigger: 'new_season',
    payload: { seasonNumber: 3 },
    isRead: false,
    readAt: null,
    createdAt: new Date('2025-01-15T10:00:00Z'),
  };

  const mockMediaRow = {
    id: 'media-1',
    type: 'show',
    title: 'Breaking Bad',
    slug: 'breaking-bad',
    posterPath: '/poster.jpg',
  };

  const createMockChain = (returnValue: any[] = [], shouldReject = false) => {
    const chain: any = {
      values: jest.fn().mockReturnThis(),
      onConflictDoNothing: jest.fn().mockReturnThis(),
      returning: shouldReject
        ? jest.fn().mockRejectedValue(new Error('DB error'))
        : jest.fn().mockResolvedValue(returnValue),
    };
    return chain;
  };

  const createSelectChain = (returnValue: any[] = [], shouldReject = false) => {
    const chain: any = {
      from: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
    };
    if (shouldReject) {
      chain.then = (_: any, rej: any) => Promise.reject(new Error('DB error')).catch(rej);
    } else {
      chain.then = (res: any) => Promise.resolve(returnValue).then(res);
    }
    return chain;
  };

  const createUpdateChain = (returnValue: any[] = [], shouldReject = false) => {
    const chain: any = {
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      returning: shouldReject
        ? jest.fn().mockRejectedValue(new Error('DB error'))
        : jest.fn().mockResolvedValue(returnValue),
    };
    return chain;
  };

  beforeEach(async () => {
    mockDb = {
      insert: jest.fn(),
      select: jest.fn(),
      update: jest.fn(),
    };
    feed = {
      pageGroups: jest.fn().mockResolvedValue([]),
      countGroups: jest.fn().mockResolvedValue(0),
      replySources: jest.fn().mockResolvedValue(new Map()),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DrizzleUserNotificationRepository,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
        { provide: NotificationsFeedQuery, useValue: feed },
      ],
    }).compile();

    repository = module.get<DrizzleUserNotificationRepository>(DrizzleUserNotificationRepository);
  });

  describe('createMany - exactly-once invariant', () => {
    it('should use onConflictDoNothing to prevent duplicates', async () => {
      const insertChain = createMockChain([{ id: 'n1' }, { id: 'n2' }]);
      mockDb.insert.mockReturnValue(insertChain);

      const events = [
        {
          userId: 'user-1',
          mediaItemId: 'media-1',
          subscriptionId: 'sub-1',
          trigger: 'new_season' as const,
          payload: { seasonNumber: 3 },
        },
        {
          userId: 'user-2',
          mediaItemId: 'media-1',
          subscriptionId: 'sub-2',
          trigger: 'new_season' as const,
          payload: { seasonNumber: 3 },
        },
      ];

      await repository.createMany(events);

      expect(insertChain.onConflictDoNothing).toHaveBeenCalled();
    });

    it('should return count of actually created notifications', async () => {
      const insertChain = createMockChain([{ id: 'n1' }, { id: 'n2' }]);
      mockDb.insert.mockReturnValue(insertChain);

      const events = [
        { userId: 'u1', mediaItemId: 'm1', subscriptionId: 's1', trigger: 'new_season' as const },
        { userId: 'u2', mediaItemId: 'm1', subscriptionId: 's2', trigger: 'new_season' as const },
        { userId: 'u1', mediaItemId: 'm1', subscriptionId: 's1', trigger: 'new_season' as const },
      ];

      const count = await repository.createMany(events);

      expect(count).toBe(2);
    });

    it('should return 0 for empty array', async () => {
      const count = await repository.createMany([]);
      expect(count).toBe(0);
      expect(mockDb.insert).not.toHaveBeenCalled();
    });

    it('should throw DatabaseException on error', async () => {
      const insertChain = createMockChain([], true);
      mockDb.insert.mockReturnValue(insertChain);

      await expect(
        repository.createMany([
          { userId: 'u1', mediaItemId: 'm1', subscriptionId: 's1', trigger: 'new_season' as const },
        ]),
      ).rejects.toThrow(DatabaseException);
    });
  });

  describe('create - single notification', () => {
    it('should create notification and return entity', async () => {
      const insertChain = createMockChain([mockNotificationRow]);
      mockDb.insert.mockReturnValue(insertChain);

      const result = await repository.create({
        userId: 'user-1',
        mediaItemId: 'media-1',
        subscriptionId: 'sub-1',
        trigger: 'new_season',
        payload: { seasonNumber: 3 },
      });

      expect(result).not.toBeNull();
      expect(result?.id).toBe('notif-1');
      expect(result?.trigger).toBe('new_season');
    });

    it('maps a person notification without a subscription', async () => {
      const insertChain = createMockChain([
        {
          ...mockNotificationRow,
          subscriptionId: null,
          trigger: 'person_new_work',
          payload: null,
        },
      ]);
      mockDb.insert.mockReturnValue(insertChain);

      const result = await repository.create({
        userId: 'user-1',
        mediaItemId: 'media-1',
        subscriptionId: null,
        trigger: 'person_new_work',
      });

      expect(insertChain.values).toHaveBeenCalledWith(
        expect.objectContaining({ subscriptionId: null, trigger: 'person_new_work' }),
      );
      expect(result?.subscriptionId).toBeNull();
      expect(result?.trigger).toBe('person_new_work');
    });

    it('should return null on duplicate (conflict ignored)', async () => {
      const insertChain = createMockChain([]);
      mockDb.insert.mockReturnValue(insertChain);

      const result = await repository.create({
        userId: 'user-1',
        mediaItemId: 'media-1',
        subscriptionId: 'sub-1',
        trigger: 'new_season',
      });

      expect(result).toBeNull();
    });

    it('should throw DatabaseException on error', async () => {
      const insertChain = createMockChain([], true);
      mockDb.insert.mockReturnValue(insertChain);

      await expect(
        repository.create({
          userId: 'user-1',
          mediaItemId: 'media-1',
          subscriptionId: 'sub-1',
          trigger: 'new_season',
        }),
      ).rejects.toThrow(DatabaseException);
    });
  });

  describe('listWithMedia', () => {
    const head = (id: string, unread = true, actorIds: string[] = []) => ({
      id,
      placedAt: new Date('2025-02-01T00:00:00Z'),
      unread,
      actorIds,
      firstUnreadReplyId: unread ? 'reply-first' : null,
      threadMuted: false,
    });

    it('loads the group heads of the page in their order, with media', async () => {
      feed.pageGroups.mockResolvedValue([head('notif-2'), head('notif-1')]);
      mockDb.select.mockReturnValue(
        createSelectChain([
          { notification: mockNotificationRow, media: mockMediaRow },
          { notification: { ...mockNotificationRow, id: 'notif-2' }, media: mockMediaRow },
        ]),
      );

      const result = await repository.listWithMedia('user-1', 20, 40, true);

      expect(feed.pageGroups).toHaveBeenCalledWith('user-1', true, 20, 40);
      expect(result.map((item) => item.id)).toEqual(['notif-2', 'notif-1']);
      expect(result[0].mediaSummary?.title).toBe('Breaking Bad');
      expect(result[0].createdAt).toEqual(new Date('2025-02-01T00:00:00Z'));
      expect(result[0].discussionGroup).toBeUndefined();
    });

    it('attaches the group of a review reply notification', async () => {
      feed.pageGroups.mockResolvedValue([head('notif-reply', true, ['a', 'b', 'a'])]);
      mockDb.select.mockReturnValue(
        createSelectChain([
          {
            notification: {
              ...mockNotificationRow,
              id: 'notif-reply',
              subscriptionId: null,
              trigger: 'review_reply',
              payload: { reviewId: 'review-1', replyId: 'reply-1' },
            },
            media: mockMediaRow,
          },
        ]),
      );

      const [item] = await repository.listWithMedia('user-1');

      expect(item.discussionGroup).toEqual({
        actorIds: ['a', 'b', 'a'],
        firstUnreadReplyId: 'reply-first',
        threadMuted: false,
      });
      expect(item.isRead).toBe(false);
    });

    it('marks a group read only when none of its rows is unread', async () => {
      feed.pageGroups.mockResolvedValue([head('notif-1', false)]);
      mockDb.select.mockReturnValue(
        createSelectChain([{ notification: mockNotificationRow, media: mockMediaRow }]),
      );

      const [item] = await repository.listWithMedia('user-1');

      expect(item.isRead).toBe(true);
    });

    it('returns an import review notification without a media summary', async () => {
      const importReviewRow = {
        ...mockNotificationRow,
        id: 'notif-import',
        mediaItemId: null,
        subscriptionId: null,
        trigger: 'import_review',
        payload: { importSource: 'kinorium', missingTitles: 37, showsWithoutProgress: 0 },
      };
      feed.pageGroups.mockResolvedValue([head('notif-import')]);
      mockDb.select.mockReturnValue(
        createSelectChain([{ notification: importReviewRow, media: null }]),
      );

      const [notification] = await repository.listWithMedia('user-1');

      expect(notification.mediaSummary).toBeNull();
      expect(notification.payload).toEqual(importReviewRow.payload);
    });

    it('skips the row query for an empty page', async () => {
      await expect(repository.listWithMedia('user-1')).resolves.toEqual([]);
      expect(mockDb.select).not.toHaveBeenCalled();
    });

    it('should throw DatabaseException on error', async () => {
      feed.pageGroups.mockRejectedValue(new Error('DB error'));

      await expect(repository.listWithMedia('user-1')).rejects.toThrow(DatabaseException);
    });
  });

  describe('countGroups', () => {
    it('answers total and unread groups from one query', async () => {
      const counts = { total: 10, unread: 3, latestUnreadAt: new Date('2026-12-22T07:00:00Z') };
      feed.countGroups.mockResolvedValue(counts);

      await expect(repository.countGroups('user-1')).resolves.toEqual(counts);
      expect(feed.countGroups).toHaveBeenCalledTimes(1);
      expect(feed.countGroups).toHaveBeenCalledWith('user-1');
    });

    it('should throw DatabaseException on error', async () => {
      feed.countGroups.mockRejectedValue(new Error('DB error'));

      await expect(repository.countGroups('user-1')).rejects.toThrow(DatabaseException);
    });
  });

  describe('markAsRead - single notification', () => {
    it('should mark notification as read and return true', async () => {
      const updateChain = createUpdateChain([{ id: 'notif-1' }]);
      mockDb.update.mockReturnValue(updateChain);

      const result = await repository.markAsRead('notif-1', 'user-1');

      expect(result).toBe(true);
      expect(updateChain.set).toHaveBeenCalledWith(expect.objectContaining({ isRead: true }));
    });

    it('should return false when notification not found', async () => {
      const updateChain = createUpdateChain([]);
      mockDb.update.mockReturnValue(updateChain);

      const result = await repository.markAsRead('notif-999', 'user-1');

      expect(result).toBe(false);
    });

    it('should throw DatabaseException on error', async () => {
      const updateChain = createUpdateChain([], true);
      mockDb.update.mockReturnValue(updateChain);

      await expect(repository.markAsRead('notif-1', 'user-1')).rejects.toThrow(DatabaseException);
    });
  });

  describe('markAllAsRead - read semantics', () => {
    it('should update only unread notifications', async () => {
      const updateChain = createUpdateChain([{ id: 'n1' }, { id: 'n2' }]);
      mockDb.update.mockReturnValue(updateChain);

      const count = await repository.markAllAsRead('user-1');

      expect(count).toBe(2);
      expect(updateChain.set).toHaveBeenCalledWith(
        expect.objectContaining({
          isRead: true,
          readAt: expect.any(Date),
        }),
      );
    });

    it('should return 0 when no unread notifications', async () => {
      const updateChain = createUpdateChain([]);
      mockDb.update.mockReturnValue(updateChain);

      const count = await repository.markAllAsRead('user-1');

      expect(count).toBe(0);
    });

    it('should throw DatabaseException on error', async () => {
      const updateChain = createUpdateChain([], true);
      mockDb.update.mockReturnValue(updateChain);

      await expect(repository.markAllAsRead('user-1')).rejects.toThrow(DatabaseException);
    });
  });
});
