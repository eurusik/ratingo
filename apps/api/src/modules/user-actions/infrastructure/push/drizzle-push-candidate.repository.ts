import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, exists, gt, inArray, isNull, ne, notExists, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  NOTIFICATION_TRIGGER,
  type NotificationPayload,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import type { SubscriptionTrigger } from '@/modules/user-actions/domain/entities/user-subscription.entity';
import type {
  PushCandidate,
  PushRecipient,
} from '@/modules/user-actions/domain/push/push-candidate.entity';
import type { IPushCandidateRepository } from '@/modules/user-actions/domain/push/push-candidate.repository.interface';
import type { PushDevice, PushLocale } from '@/modules/user-actions/domain/push/push-device.entity';
import { PUSH_TRIGGERS } from '@/modules/user-actions/domain/push/push-plan.policy';

const n = schema.userNotifications;
const media = schema.mediaItems;
const replies = schema.reviewReplies;
const { reviews } = schema;
const devices = schema.pushSubscriptions;
const mutes = schema.reviewThreadMutes;

interface OwnedCandidate {
  userId: string;
  candidate: PushCandidate;
}

@Injectable()
export class DrizzlePushCandidateRepository implements IPushCandidateRepository {
  private readonly logger = new Logger(DrizzlePushCandidateRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findRecipients(since: Date): Promise<PushRecipient[]> {
    return withDbError('find push recipients', this.logger, async () => {
      const owned = await this.unreadSince(since);
      const candidatesOf = new Map<string, PushCandidate[]>();
      for (const { userId, candidate } of owned) {
        candidatesOf.set(userId, [...(candidatesOf.get(userId) ?? []), candidate]);
      }
      const waiting = [...candidatesOf].filter(([, candidates]) =>
        candidates.some(({ handledAt }) => handledAt === null),
      );
      const devicesOf = await this.devicesOf(waiting.map(([userId]) => userId));
      return waiting.map(([userId, candidates]) => ({
        userId,
        candidates,
        devices: devicesOf.get(userId) ?? [],
      }));
    });
  }

  async claim(notificationIds: string[], now: Date): Promise<string[]> {
    if (notificationIds.length === 0) return [];
    return withDbError(
      'claim notifications for push',
      this.logger,
      async () => {
        const claimed = await this.db
          .update(n)
          .set({ pushHandledAt: now })
          .where(and(inArray(n.id, notificationIds), isNull(n.pushHandledAt), eq(n.isRead, false)))
          .returning({ id: n.id });
        return claimed.map(({ id }) => id);
      },
      { count: notificationIds.length },
    );
  }

  async skipTitle(
    userId: string,
    mediaItemId: string,
    triggers: SubscriptionTrigger[],
    now: Date,
  ): Promise<void> {
    if (triggers.length === 0) return;
    await withDbError(
      'skip pushes of an unfollowed title',
      this.logger,
      () =>
        this.db
          .update(n)
          .set({ pushHandledAt: now })
          .where(
            and(
              eq(n.userId, userId),
              eq(n.mediaItemId, mediaItemId),
              inArray(n.trigger, triggers),
              isNull(n.pushHandledAt),
              eq(n.isRead, false),
            ),
          ),
      { userId, mediaItemId },
    );
  }

  private async unreadSince(since: Date): Promise<OwnedCandidate[]> {
    const isReply = eq(n.trigger, NOTIFICATION_TRIGGER.REVIEW_REPLY);
    const actors = schema.users;
    const recipients = this.db
      .select({ id: schema.users.id, notifyDiscussions: schema.users.notifyDiscussions })
      .from(schema.users)
      .where(
        and(
          isNull(schema.users.deletedAt),
          exists(
            this.db
              .select({ one: sql`1` })
              .from(devices)
              .where(eq(devices.userId, schema.users.id)),
          ),
        ),
      )
      .as('recipients');
    const threadMuted = this.db
      .select({ one: sql`1` })
      .from(mutes)
      .where(and(eq(mutes.userId, n.userId), eq(mutes.reviewId, replies.reviewId)));

    const rows = await this.db
      .select({
        id: n.id,
        userId: n.userId,
        trigger: n.trigger,
        payload: n.payload,
        createdAt: n.createdAt,
        handledAt: n.pushHandledAt,
        title: {
          id: media.id,
          type: media.type,
          slug: media.slug,
          title: media.title,
          englishTitle: media.englishTitle,
        },
        reply: {
          reviewId: replies.reviewId,
          replyId: replies.id,
          content: replies.content,
          hasSpoiler: replies.hasSpoiler,
          actorId: replies.userId,
        },
        actor: { username: actors.username, isPublic: actors.isProfilePublic },
      })
      .from(n)
      .innerJoin(recipients, eq(recipients.id, n.userId))
      .innerJoin(media, eq(media.id, n.mediaItemId))
      .leftJoin(replies, and(isReply, sql`${replies.id} = (${n.payload}->>'replyId')::uuid`))
      .leftJoin(reviews, eq(reviews.id, replies.reviewId))
      .leftJoin(actors, eq(actors.id, replies.userId))
      .where(
        and(
          eq(n.isRead, false),
          gt(n.createdAt, since),
          inArray(n.trigger, [...PUSH_TRIGGERS]),
          isNull(media.deletedAt),
          or(
            ne(n.trigger, NOTIFICATION_TRIGGER.REVIEW_REPLY),
            and(
              eq(replies.isDeleted, false),
              eq(reviews.isDeleted, false),
              eq(recipients.notifyDiscussions, true),
              notExists(threadMuted),
            ),
          ),
        ),
      );

    return rows.map(({ userId, actor, reply, payload, ...row }) => ({
      userId,
      candidate: {
        ...row,
        payload: payload as NotificationPayload | null,
        reply: reply && {
          ...reply,
          actorUsername: actor?.isPublic ? actor.username : null,
        },
      },
    }));
  }

  private async devicesOf(userIds: string[]): Promise<Map<string, PushDevice[]>> {
    const devicesOf = new Map<string, PushDevice[]>();
    if (userIds.length === 0) return devicesOf;
    const rows = await this.db.select().from(devices).where(inArray(devices.userId, userIds));
    for (const { userId, locale, ...device } of rows) {
      const own = devicesOf.get(userId) ?? [];
      devicesOf.set(userId, [...own, { ...device, locale: locale as PushLocale }]);
    }
    return devicesOf;
  }
}
