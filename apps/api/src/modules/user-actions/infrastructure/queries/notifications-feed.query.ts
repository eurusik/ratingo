import { Inject, Injectable } from '@nestjs/common';

import { eq, inArray, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { NOTIFICATION_TRIGGER } from '@/modules/user-actions/domain/entities/user-notification.entity';
import type { ReplyNotificationSource } from '@/modules/user-actions/domain/policies/reply-notification-view.policy';

export interface NotificationGroupHead {
  id: string;
  groupSize: number;
  groupActorIds: string[];
}

interface GroupHeadRow extends Record<string, unknown> {
  id: string;
  group_size: number;
  group_actor_ids: (string | null)[] | null;
}

@Injectable()
export class NotificationsFeedQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async pageGroups(
    userId: string,
    unread: boolean,
    limit: number,
    offset: number,
  ): Promise<NotificationGroupHead[]> {
    const rows = Array.from(
      await this.db.execute<GroupHeadRow>(sql`
        with visible as (${this.visible(userId, unread)}),
        ranked as (
          select
            id,
            created_at,
            row_number() over (partition by group_key order by created_at desc, id desc) as rank,
            count(*) over (partition by group_key)::int as group_size,
            array_agg(actor_id) over (partition by group_key) as group_actor_ids
          from visible
        )
        select id, group_size, group_actor_ids
        from ranked
        where rank = 1
        order by created_at desc, id desc
        limit ${limit}
        offset ${offset}
      `),
    );
    return rows.map((row) => ({
      id: row.id,
      groupSize: row.group_size,
      groupActorIds: (row.group_actor_ids ?? []).filter((id): id is string => id !== null),
    }));
  }

  async countGroups(userId: string, unread: boolean): Promise<number> {
    const row = firstOrUndefined(
      Array.from(
        await this.db.execute<{ count: number }>(sql`
        select count(distinct group_key)::int as count
        from (${this.visible(userId, unread)}) visible
      `),
      ),
    );
    return Number(row?.count ?? 0);
  }

  async replySources(replyIds: string[]): Promise<Map<string, ReplyNotificationSource>> {
    if (replyIds.length === 0) return new Map();
    const rows = await this.db
      .select({
        replyId: schema.reviewReplies.id,
        reviewId: schema.reviewReplies.reviewId,
        content: schema.reviewReplies.content,
        hasSpoiler: schema.reviewReplies.hasSpoiler,
        reviewAuthorId: schema.reviews.userId,
        actorId: schema.users.id,
        actorUsername: schema.users.username,
        actorAvatarUrl: schema.users.avatarUrl,
        actorIsProfilePublic: schema.users.isProfilePublic,
      })
      .from(schema.reviewReplies)
      .innerJoin(schema.reviews, eq(schema.reviews.id, schema.reviewReplies.reviewId))
      .innerJoin(schema.users, eq(schema.users.id, schema.reviewReplies.userId))
      .where(inArray(schema.reviewReplies.id, replyIds));

    return new Map(
      rows.map((row) => [
        row.replyId,
        {
          replyId: row.replyId,
          reviewId: row.reviewId,
          content: row.content,
          hasSpoiler: row.hasSpoiler,
          reviewAuthorId: row.reviewAuthorId,
          actor: {
            id: row.actorId,
            username: row.actorUsername,
            avatarUrl: row.actorAvatarUrl,
            isProfilePublic: row.actorIsProfilePublic ?? false,
          },
        },
      ]),
    );
  }

  private visible(userId: string, unread: boolean): SQL {
    const n = schema.userNotifications;
    const replyTrigger = sql.raw(`'${NOTIFICATION_TRIGGER.REVIEW_REPLY}'`);
    return sql`
      select
        n.id,
        n.created_at,
        rr.user_id as actor_id,
        case
          when n.trigger::text = ${replyTrigger} and not n.is_read
            then 'thread:' || (n.payload->>'reviewId')
          else n.id::text
        end as group_key
      from ${n} n
      left join ${schema.mediaItems} mi on mi.id = n.media_item_id
      left join ${schema.reviewReplies} rr on rr.id = case
        when n.trigger::text = ${replyTrigger} then (n.payload->>'replyId')::uuid
      end
      left join ${schema.reviews} rv on rv.id = rr.review_id
      where n.user_id = ${userId}
        and mi.deleted_at is null
        and (
          n.trigger::text <> ${replyTrigger}
          or (rr.is_deleted = false and rv.is_deleted = false)
        )
        ${unread ? sql`and n.is_read = false` : sql``}
    `;
  }
}
