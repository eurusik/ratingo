import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { ImageMapper } from '@/common/mappers/image.mapper';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  NOTIFICATION_TRIGGER,
  type UserNotification,
  type NotificationPayload,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import type { ReplyNotificationSource } from '@/modules/user-actions/domain/policies/reply-notification-view.policy';
import {
  type IUserNotificationRepository,
  type CreateNotificationData,
  type NotificationWithMedia,
} from '@/modules/user-actions/domain/repositories/user-notification.repository.interface';

import { NotificationsFeedQuery } from '../queries/notifications-feed.query';

function readState(data: CreateNotificationData): {
  createdAt?: Date;
  isRead?: boolean;
  readAt?: Date;
} {
  return {
    ...(data.createdAt ? { createdAt: data.createdAt } : {}),
    ...(data.readAt ? { isRead: true, readAt: data.readAt } : {}),
  };
}

/**
 * Drizzle implementation of user notification repository.
 */
@Injectable()
export class DrizzleUserNotificationRepository implements IUserNotificationRepository {
  private readonly logger = new Logger(DrizzleUserNotificationRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly feed: NotificationsFeedQuery,
  ) {}

  /**
   * Creates a notification. Returns null if duplicate (conflict ignored).
   */
  async create(data: CreateNotificationData): Promise<UserNotification | null> {
    return withDbError(
      'create notification',
      this.logger,
      async () => {
        const row = firstOrUndefined(
          await this.db
            .insert(schema.userNotifications)
            .values({
              userId: data.userId,
              mediaItemId: data.mediaItemId,
              subscriptionId: data.subscriptionId,
              trigger: data.trigger,
              payload: data.payload ?? null,
              ...readState(data),
            })
            .onConflictDoNothing()
            .returning(),
        );

        return row ? this.mapRow(row) : null;
      },
      { userId: data.userId, mediaItemId: data.mediaItemId },
    );
  }

  /**
   * Creates multiple notifications in bulk. Returns count of created.
   */
  async createMany(data: CreateNotificationData[]): Promise<number> {
    if (data.length === 0) return 0;

    return withDbError(
      'create notifications bulk',
      this.logger,
      async () => {
        const result = await this.db
          .insert(schema.userNotifications)
          .values(
            data.map((d) => ({
              userId: d.userId,
              mediaItemId: d.mediaItemId,
              subscriptionId: d.subscriptionId,
              trigger: d.trigger,
              payload: d.payload ?? null,
              ...readState(d),
            })),
          )
          .onConflictDoNothing()
          .returning({ id: schema.userNotifications.id });

        return result.length;
      },
      { count: data.length },
    );
  }

  async listWithMedia(
    userId: string,
    limit = DEFAULT_PAGE_SIZE,
    offset = 0,
    unread?: boolean,
  ): Promise<NotificationWithMedia[]> {
    return withDbError(
      'list notifications',
      this.logger,
      async () => {
        const heads = await this.feed.pageGroups(userId, unread === true, limit, offset);
        if (heads.length === 0) return [];

        const rows = await this.db
          .select({
            notification: schema.userNotifications,
            media: {
              id: schema.mediaItems.id,
              type: schema.mediaItems.type,
              title: schema.mediaItems.title,
              slug: schema.mediaItems.slug,
              posterPath: schema.mediaItems.posterPath,
            },
          })
          .from(schema.userNotifications)
          .leftJoin(
            schema.mediaItems,
            eq(schema.mediaItems.id, schema.userNotifications.mediaItemId),
          )
          .where(
            inArray(
              schema.userNotifications.id,
              heads.map((head) => head.id),
            ),
          );

        const byId = new Map(rows.map((row) => [row.notification.id, row]));
        return heads.flatMap((head) => {
          const row = byId.get(head.id);
          if (!row) return [];
          const notification = this.mapRow(row.notification);
          return [
            {
              ...notification,
              mediaSummary: row.media && {
                id: row.media.id,
                type: row.media.type as MediaType,
                title: row.media.title,
                slug: row.media.slug,
                poster: ImageMapper.toPoster(row.media.posterPath),
              },
              ...(notification.trigger === NOTIFICATION_TRIGGER.REVIEW_REPLY
                ? { replyGroup: { size: head.groupSize, actorIds: head.groupActorIds } }
                : {}),
            },
          ];
        });
      },
      { userId, limit, offset, unread },
    );
  }

  async countUnread(userId: string): Promise<number> {
    return withDbError(
      'count unread notifications',
      this.logger,
      () => this.feed.countGroups(userId, true),
      { userId },
    );
  }

  async countTotal(userId: string, unread?: boolean): Promise<number> {
    return withDbError(
      'count total notifications',
      this.logger,
      () => this.feed.countGroups(userId, unread === true),
      { userId, unread },
    );
  }

  async findReplySources(replyIds: string[]): Promise<Map<string, ReplyNotificationSource>> {
    return withDbError(
      'find reply notification sources',
      this.logger,
      () => this.feed.replySources(replyIds),
      { replyIds: replyIds.length },
    );
  }

  async markAsRead(notificationId: string, userId: string): Promise<boolean> {
    return withDbError(
      'mark notification as read',
      this.logger,
      async () => {
        const n = schema.userNotifications;
        const replyTrigger = sql.raw(`'${NOTIFICATION_TRIGGER.REVIEW_REPLY}'`);
        const sameThread = sql`(
          ${n.trigger}::text = ${replyTrigger}
          and ${n.isRead} = false
          and ${n.payload}->>'reviewId' = (
            select clicked.payload->>'reviewId'
            from ${n} clicked
            where clicked.id = ${notificationId}
              and clicked.user_id = ${userId}
              and clicked.trigger::text = ${replyTrigger}
              and clicked.is_read = false
          )
        )`;
        const result = await this.db
          .update(n)
          .set({ isRead: true, readAt: new Date() })
          .where(and(eq(n.userId, userId), or(eq(n.id, notificationId), sameThread)))
          .returning({ id: n.id });
        return result.length > 0;
      },
      { notificationId, userId },
    );
  }

  /**
   * Marks all notifications as read.
   */
  async markAllAsRead(userId: string): Promise<number> {
    return withDbError(
      'mark all notifications as read',
      this.logger,
      async () => {
        const result = await this.db
          .update(schema.userNotifications)
          .set({ isRead: true, readAt: new Date() })
          .where(
            and(
              eq(schema.userNotifications.userId, userId),
              eq(schema.userNotifications.isRead, false),
            ),
          )
          .returning({ id: schema.userNotifications.id });
        return result.length;
      },
      { userId },
    );
  }

  private mapRow(row: typeof schema.userNotifications.$inferSelect): UserNotification {
    return {
      id: row.id,
      userId: row.userId,
      mediaItemId: row.mediaItemId,
      subscriptionId: row.subscriptionId,
      trigger: row.trigger,
      payload: row.payload as NotificationPayload | null,
      isRead: row.isRead,
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  }
}
