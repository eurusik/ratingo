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
  unread: boolean;
  actorIds: string[];
  firstUnreadReplyId: string | null;
  threadMuted: boolean;
}

export interface NotificationGroupCounts {
  total: number;
  unread: number;
  latestUnreadAt: Date | null;
}

interface GroupCountsRow extends Record<string, unknown> {
  total: number;
  unread: number;
  latest_unread_at_ms: string | null;
}

interface GroupHeadRow extends Record<string, unknown> {
  id: string;
  unread: boolean;
  unread_actor_ids: (string | null)[] | null;
  all_actor_ids: (string | null)[] | null;
  first_unread_reply_id: string | null;
  thread_muted: boolean;
}

function presentIds(ids: (string | null)[] | null): string[] {
  return (ids ?? []).filter((id): id is string => id !== null);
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
        select
          (array_agg(id order by created_at desc, id desc))[1] as id,
          bool_or(not is_read) as unread,
          array_agg(actor_id) filter (where not is_read) as unread_actor_ids,
          array_agg(actor_id) as all_actor_ids,
          (array_agg(reply_id order by created_at, id) filter (where not is_read))[1]
            as first_unread_reply_id,
          bool_or(thread_muted) as thread_muted
        from (${this.visible(userId)}) visible
        group by group_key
        ${unread ? sql`having bool_or(not is_read)` : sql``}
        order by max(created_at) desc, (array_agg(id order by created_at desc, id desc))[1] desc
        limit ${limit}
        offset ${offset}
      `),
    );
    return rows.map((row) => ({
      id: row.id,
      unread: row.unread,
      actorIds: presentIds(row.unread ? row.unread_actor_ids : row.all_actor_ids),
      firstUnreadReplyId: row.first_unread_reply_id,
      threadMuted: row.thread_muted,
    }));
  }

  async countGroups(userId: string): Promise<NotificationGroupCounts> {
    const row = firstOrUndefined(
      Array.from(
        await this.db.execute<GroupCountsRow>(sql`
          select
            count(*)::int as total,
            count(*) filter (where unread)::int as unread,
            floor(extract(epoch from max(latest_unread_at)) * 1000)::bigint as latest_unread_at_ms
          from (
            select
              bool_or(not is_read) as unread,
              max(created_at) filter (where not is_read) as latest_unread_at
            from (${this.visible(userId)}) visible
            group by group_key
          ) groups
        `),
      ),
    );
    const latestUnreadAtMs = row?.latest_unread_at_ms ?? null;
    return {
      total: Number(row?.total ?? 0),
      unread: Number(row?.unread ?? 0),
      latestUnreadAt: latestUnreadAtMs === null ? null : new Date(Number(latestUnreadAtMs)),
    };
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

  private visible(userId: string): SQL {
    const n = schema.userNotifications;
    const replyTrigger = sql.raw(`'${NOTIFICATION_TRIGGER.REVIEW_REPLY}'`);
    return sql`
      select
        n.id,
        n.created_at,
        n.is_read,
        rr.id as reply_id,
        rr.user_id as actor_id,
        case
          when n.trigger::text = ${replyTrigger} then 'thread:' || (n.payload->>'reviewId')
          else n.id::text
        end as group_key,
        exists (
          select 1 from ${schema.reviewThreadMutes} m
          where m.user_id = n.user_id and m.review_id = rr.review_id
        ) as thread_muted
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
    `;
  }
}
